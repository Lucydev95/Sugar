// Hiding the address from members: rewritten STUN answers and cleaned descriptions,
// then real desktop clients. LEGACY=<app folder of an older version> gives the
// second guest that version. MODE=relay gives them a relay they require.
const assert = require("node:assert"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  vm = require("node:vm"),
  { createHmac } = require("node:crypto"),
  { crc32 } = require("node:zlib"),
  { execFileSync } = require("node:child_process");
const { mask, validCheck } = require("./app/media-route");

function stun(type, attributes, password) {
  let b = Buffer.alloc(20);
  b.writeUInt16BE(type);
  b.writeUInt32BE(0x2112a442, 4);
  b.fill(7, 8);
  const add = (kind, value) => {
    const head = Buffer.alloc(4);
    head.writeUInt16BE(kind);
    head.writeUInt16BE(value.length, 2);
    b = Buffer.concat([b, head, value, Buffer.alloc(-value.length & 3)]);
  };
  for (const [kind, value] of attributes) add(kind, value);
  b.writeUInt16BE(b.length + 4, 2);
  add(8, createHmac("sha1", password).update(b).digest());
  b.writeUInt16BE(b.length - 12, 2);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE((crc32(b) ^ 0x5354554e) >>> 0);
  add(0x8028, crc);
  return b;
}
function units() {
  const password = "abcdefghijklmnopqrstuvwx",
    fixed = (hex) => Buffer.from(hex, "hex"),
    xored = fixed("0001a147" + "2b18a645"),
    plain = fixed("00010035" + "c0a80107");
  for (const [type, before, after] of [
    [0x20, xored, "0001211b" + "e112a643"],
    [1, plain, "00010009" + "c0000201"],
  ]) {
    const extra = [0xc057, fixed("00010032")];
    const out = mask(stun(0x101, [[type, before], extra], password), password);
    assert.deepEqual(
      out,
      stun(0x101, [[type, fixed(after)], extra], password),
      "rewritten and signed again",
    );
  }
  const request = stun(1, [[6, Buffer.from("abcd:efgh")]], password);
  assert.deepEqual(mask(request, password), request);
  assert(validCheck(request, password));
  const media = Buffer.from("80600001aabbccdd", "hex");
  assert.equal(mask(media, password), media);
  // Unknown address formats and damaged packets stay here.
  assert.equal(
    mask(stun(0x101, [[0x20, Buffer.alloc(20)]], password), password),
    null,
  );
  assert.equal(mask(Buffer.from("0101ffff2112a442", "hex"), password), null);
  assert.equal(mask(stun(0x101, [], password).subarray(0, 30), password), null);

  const code = fs
    .readFileSync("app/network.js", "utf8")
    .split("function storeUpdates")[0];
  const clean = vm.runInNewContext(code + ";withoutAddresses");
  const { sdp } = clean({
    type: "offer",
    sdp: [
      "v=0",
      "o=- 1 2 IN IP4 127.0.0.1",
      "m=audio 50123 UDP/TLS/RTP/SAVPF 111",
      "c=IN IP4 203.0.113.9",
      "a=rtcp:50124 IN IP4 203.0.113.9",
      "a=candidate:1 1 udp 1 192.168.1.7 50123 typ host",
      "a=ice-pwd:x",
      "a=end-of-candidates",
      "m=video 0 UDP/TLS/RTP/SAVPF 96",
      "c=IN IP6 2001:db8::1",
      "",
    ].join("\r\n"),
  });
  assert.equal(
    sdp,
    [
      "v=0",
      "o=- 1 2 IN IP4 127.0.0.1",
      "m=audio 9 UDP/TLS/RTP/SAVPF 111",
      "c=IN IP4 0.0.0.0",
      "a=rtcp:9 IN IP4 0.0.0.0",
      "a=ice-pwd:x",
      "m=video 0 UDP/TLS/RTP/SAVPF 96",
      "c=IN IP4 0.0.0.0",
      "",
    ].join("\r\n"),
  );
  console.log("Answers and descriptions carry no address");
}

const ORDER = [],
  apps = [],
  addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => !i.internal)
    .map((i) => i.address);
async function open(name, folder = "app") {
  const { _electron } = require("playwright");
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : [folder]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" +
        fs.mkdtempSync(path.join(os.tmpdir(), "sugar-hide-" + name)),
    ],
    timeout: 30000,
  });
  apps.push(app);
  ORDER.push(name);
  const p = await app.firstWindow();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => console.log(name, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(name, m.text().slice(0, 200));
  });
  await p.fill("#nickname", name);
  // Everything this side gets from others, and every address it tries.
  await p.evaluate(() => {
    window.gotSignals = [];
    api.listen((m) => {
      if (m.type === "signal" || m.type === "handover")
        gotSignals.push(JSON.stringify(m));
    });
    window.triedICE = [];
    const add = RTCPeerConnection.prototype.addIceCandidate;
    RTCPeerConnection.prototype.addIceCandidate = function (c) {
      triedICE.push([this, c.candidate]);
      return add.call(this, c);
    };
  });
  return p;
}
const between = (p, name) =>
  p.evaluate(async (name) => {
    const peer = [...peers.values()].find((x) => x.user.name === name);
    const stats = await peer.pc.getStats();
    const { selectedCandidatePairId: id } = [...stats.values()].find(
      (x) => x.type === "transport",
    );
    const pair = stats.get(id),
      far = pair && stats.get(pair.remoteCandidateId);
    return {
      hosted: !!far && far.port === peer.route?.port,
      hide: !!peer.hide,
      // What this side knows about the other one.
      known: [...stats.values()]
        .filter((x) => x.type === "remote-candidate")
        .map((x) => x.address + ":" + x.port),
      tried: triedICE.filter(([pc]) => pc === peer.pc).map(([, c]) => c),
      remote: peer.pc.remoteDescription.sdp,
    };
  }, name);
const wired = (p, count) =>
  p.waitForFunction(
    (n) =>
      peers.size === n &&
      [...peers.values()].every((x) => x.dc?.readyState === "open"),
    count,
  );
(async () => {
  units();
  if (process.env.ONLY === "units") return;
  assert(addresses.length, "needs a network");
  const [a, b, c] = await Promise.all([
    open("Hosty"),
    open("Hidden"),
    open("Other", process.env.LEGACY),
  ]);
  await b.click("#setupOptions");
  await b.click('#modal button:text-is("Network & updates")');
  assert.equal(await b.isChecked("#hideIp"), false, "off at first");
  await b.check("#hideIp");
  if (process.env.SHOT)
    await b.screenshot({ path: process.env.SHOT + "/hide-ip.png" });
  await b.click('#modal button:text-is("Save settings")');
  await b.waitForFunction(() => !$("modal").open);
  await b.click("#join");
  assert.match(await b.innerText("#hint"), /other members can't/);
  if (process.env.MODE === "relay")
    await c.evaluate(() => {
      relay = {
        only: true,
        server: { urls: "turn:127.0.0.1:9", username: "u", credential: "p" },
      };
    });
  await a.fill("#port", "47884");
  await a.fill("#title", "Moon Club");
  await a.click("#start");
  await a.waitForSelector("#room");
  // What arrives from the hidden member inside their packets.
  await apps[ORDER.indexOf("Other")].evaluate(() => {
    const { Socket } = process.getBuiltinModule("node:dgram"),
      send = Socket.prototype.send;
    globalThis.arrived = [];
    Socket.prototype.send = function (b, ...rest) {
      if (b[0] < 4) arrived.push(b.toString("hex"));
      return send.call(this, b, ...rest);
    };
  });
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  for (const p of [b, c]) {
    await p.click("#join");
    await p.fill("#url", invite);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  const began = Date.now();
  await wired(b, 2);
  console.log("connected after", Date.now() - began, "ms");
  await c.waitForFunction(
    () =>
      [...peers.values()].find((x) => x.user.name === "Hidden")?.dc
        ?.readyState === "open",
  );
  async function check() {
    for (const [p, name] of [
      [b, "Other"],
      [c, "Hidden"],
      [a, "Hidden"],
      [b, "Hosty"],
    ]) {
      const s = await between(p, name);
      assert(s.hosted, name + " is reached through the host");
      // A reconnect opens another local route, and the old one can stay listed.
      const local = s.tried
        .filter((x) => x.includes("candidate:47092 "))
        .map((x) => x.split(" ").slice(4, 6).join(":"));
      assert(
        s.known.length && s.known.every((x) => local.includes(x)),
        "only local routes are known: " + s.known + " / " + local,
      );
      if (p === b || name === "Hidden") {
        assert(s.tried.every((x) => x.includes("candidate:47092 ")));
        assert(
          (s.remote.match(/^a=candidate.*/gm) || []).every((x) =>
            x.includes("candidate:47092 "),
          ),
        );
      }
    }
    // Everything the others were told by the hidden member.
    const uid = await b.evaluate(() => me);
    for (const p of [a, c])
      for (const line of await p.evaluate(() => gotSignals)) {
        const m = JSON.parse(line);
        if (m.from !== uid) continue;
        assert(!/candidate/i.test(line), "no candidate");
        for (const x of addresses) assert(!line.includes(x), "no address");
      }
  }
  await check();
  console.log("Members reach the hidden member only through the host");
  if (!process.env.MODE && !process.env.LEGACY) {
    const s = await between(a, "Other");
    assert(!s.hosted && s.known.length, "others still connect directly");
  }
  // Private messages, voice, files and a stream.
  await b.waitForFunction(() => [...peers.values()].every((x) => x.secure));
  for (const p of [b, c]) await p.click('[data-room="Lounge"]');
  const hears = (p, name, kind, n) =>
    p.waitForFunction(
      async ([name, kind, n]) => {
        const peer = [...peers.values()].find((x) => x.user.name === name);
        return [...(await peer.pc.getStats()).values()].some(
          (x) =>
            x.type === "inbound-rtp" &&
            x.kind === kind &&
            x.packetsReceived > n,
        );
      },
      [name, kind, n],
    );
  await hears(b, "Other", "audio", 25);
  await hears(c, "Hidden", "audio", 25);
  console.log("Voice both ways");
  await b.bringToFront();
  await b.click("#share");
  await b.locator(".grid button").first().click();
  await b.selectOption("#fps", "30");
  await b.click("#begin");
  await b.waitForFunction(() => !!display);
  assert.equal(await b.evaluate(() => activeProfile.mbps), 8);
  await c.click("#live button");
  await c.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  console.log("Stream through the host");
  // A real break: the host stops answering for a while.
  const windows = process.platform === "win32",
    powershell = (code) =>
      execFileSync("powershell", ["-NoProfile", "-Command", code], {
        encoding: "utf8",
      });
  const core = Number(
    windows
      ? powershell(
          "(Get-NetTCPConnection -LocalPort 47884 -State Listen | Select-Object -First 1).OwningProcess",
        )
      : execFileSync("pgrep", [
          "-P",
          apps[ORDER.indexOf("Hosty")].process().pid,
          "rally-core",
        ]),
  );
  assert(core > 0, "the host's server is running");
  // Windows has no signals to pause a program.
  const pause = (on) =>
    windows
      ? powershell(
          `$t = Add-Type -PassThru -Name N -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h); [DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr h);'; $t::${on ? "NtSuspendProcess" : "NtResumeProcess"}((Get-Process -Id ${core}).Handle)`,
        )
      : process.kill(core, on ? "SIGSTOP" : "SIGCONT");
  const states = () =>
    c.evaluate(
      () =>
        [...peers.values()].find((x) => x.user.name === "Hidden").pc
          .iceConnectionState,
    );
  pause(true);
  for (let n = 0; n < 100 && (await states()) !== "disconnected"; n++)
    await b.waitForTimeout(200);
  assert.equal(await states(), "disconnected");
  await b.waitForTimeout(4000);
  pause(false);
  const back = Date.now();
  const got = () =>
    c.evaluate(async () => {
      const p = [...peers.values()].find((x) => x.user.name === "Hidden");
      const t = [...(await p.pc.getStats()).values()].find(
        (x) => x.type === "transport",
      );
      return t.bytesReceived;
    });
  // Three seconds in a row, because an old route can come back for a moment.
  for (let last = await got(), flowing = 0; flowing < 3; ) {
    assert(Date.now() - back < 45000, "flowing again after a break");
    await b.waitForTimeout(1000);
    const now = await got();
    flowing = now > last + 1000 ? flowing + 1 : 0;
    last = now;
  }
  console.log("Reconnected after", Date.now() - back - 3000, "ms");
  await check();
  const packets = await apps[ORDER.indexOf("Other")].evaluate(() => arrived);
  const inside = (address, xor) =>
    address
      .split(".")
      .map((n, i) => (n ^ (xor ? [0x21, 0x12, 0xa4, 0x42][i] : 0)).toString(16))
      .map((n) => n.padStart(2, "0"))
      .join("");
  for (const address of addresses.filter((x) => x.includes(".")))
    for (const xor of [true, false])
      assert(
        !packets.some((x) => x.includes(inside(address, xor))),
        "no address in packets",
      );
  assert(packets.some((x) => x.includes("002000080001211b" + "e112a643")));
  console.log("No address in", packets.length, "connection checks");
  console.log("A reconnect stays on the host");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app.close();
  });

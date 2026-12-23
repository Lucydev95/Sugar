"use strict";
// Connection check, signal grades and the report scrubber, without a desktop.
globalThis.tr = require("./app/lang");
const assert = require("node:assert/strict"),
  dgram = require("node:dgram"),
  fs = require("node:fs"),
  net = require("node:net"),
  os = require("node:os"),
  path = require("node:path");
const quality = require("./app/quality"),
  diag = require("./app/diagnostics"),
  report = require("./app/report"),
  probe = require("./app/probe"),
  { connect, lostReason, rooms } = require("./app/room");
const never = new AbortController().signal;

/* scrubber */
{
  const { scrub } = report;
  const gone = (text, secret, secrets = []) => {
    const out = scrub(text, secrets);
    assert(
      !out.toLowerCase().includes(secret.toLowerCase()),
      text + " became " + out,
    );
    return out;
  };
  for (const ip of [
    "192.168.1.20",
    "203.0.113.255",
    "2001:db8::1",
    "2001:0db8:0000:0000:0000:ff00:0042:8329",
    "fe80::1ff:fe23:4567:890a%eth0",
    "fe80::1%wlp2s0",
    "::ffff:192.0.2.128",
    "::1",
    "fd12:3456:789a::",
    "64:ff9b::192.0.2.33",
    "aa:bb:cc:dd:ee:ff",
    "AA-BB-CC-DD-EE-FF",
  ])
    for (const wrap of [
      "%",
      "at % now",
      "[%]:47820",
      "udp:%",
      "addr=%,",
      "(%)",
      "from %.",
      '"%"',
      "% %",
    ])
      gone(
        wrap.replaceAll("%", () => ip),
        ip,
      );
  gone("fe80::1:47820", "47820");
  gone("connect 10.1.2.3:47820 failed", "47820");
  for (const link of [
    "sugar://10.0.0.2:47820/" + "A".repeat(64) + "/" + "b".repeat(64),
    "sugar://join/" + "Ab3_".repeat(32),
    "https://lucydev95.github.io/Sugar/#" + "Ab3-".repeat(32),
    "turns:relay.nova.example:5349?transport=tcp",
    "wss://nova.example/x",
  ]) {
    gone("see " + link + " ok", link.slice(8));
    gone("see " + link + " ok", "example");
  }
  gone("id 0123456789abcdef0123", "0123456789abcdef");
  gone("b 3f2b8c1e-5f0a-4c1d-9e8b-112233445566", "112233445566");
  gone("t c2VjcmV0LXRva2VuLXZhbHVlLTEyMw==", "c2VjcmV0");
  gone("mail nova.star@example.org now", "nova.star");
  gone("on nova-pc.local", "nova-pc");
  // Windows and Unix home folders, also when nobody named them.
  for (const p of [
    "C:\\Users\\Nova Star\\AppData\\Roaming",
    "C:\\\\Users\\\\Nova Star\\\\AppData",
    "file:///C:/Users/Nova Star/x",
    "D:/Users/Nova Star/x.js:10:4",
    "/home/Nova Star/.config",
    "/Users/Nova Star/Library",
    "\\\\Star-nas\\share\\x",
  ])
    gone("open '" + p + "'", "Star\\".slice(0, 4));
  gone("x C:/Data/Zed/y", "Zed", ["C:\\Data\\Zed"]);
  gone("x C:\\\\Data\\\\Zed\\\\y", "Zed", ["C:\\Data\\Zed"]);
  // Names in other scripts, other spellings and beside punctuation.
  gone("user Zoë!", "Zoë", ["Zoe\u0308"]);
  gone("user Zoe\u0308!".normalize("NFD"), "Zoë", ["Zoë"]);
  gone("a李雷b", "李雷", ["李雷"]);
  gone("hi 🦊fox🦊", "🦊fox🦊", ["🦊fox🦊"]);
  gone("ÅSA_desktop", "åsa", ["Åsa"]);
  gone("x NOVA-PC y", "nova", ["Nova"]);
  gone("a (.*)+$ b", "(.*)+$", ["(.*)+$"]);
  gone("The  Hide\tout", "Hide", ["The Hide out"]);
  // Ordinary details stay.
  const kept =
    "Electron 45.8.2 on 6.8.0 at 12:30:45, 2026-12-22 12:30 UTC, Chrome 140.0.7339.133, 47% CPU, direct_rendering_display_compositor: disabled_off_ok, NVIDIA GeForce RTX 3070/PCIe/SSE2";
  assert.equal(scrub(kept, ["a", "45", "7", "", null, {}]), kept);
  assert.equal(scrub("Alabama", ["Al"]), "Alabama");
  assert.equal(scrub("tab: 1", ["Tab"], new Set(["tab"])), "tab: 1");
  const long = scrub("a:".repeat(20000) + "f".repeat(40000), ["x".repeat(400)]);
  assert(long.length < 1000);
  console.log("Scrubber passed");
}

/* report */
{
  const system = {
    version: "1.0.0",
    format: "RPM",
    electron: "45.8.2",
    platform: "linux",
    release: "6.8.0-nova-custom",
    arch: "x64",
    uptime: 125,
    cpu: "AMD Ryzen 7\u0000\n5800X",
    cores: 16,
    memory: 2 ** 35,
    free: 2 ** 34,
    gpu: "ANGLE (AMD)",
    features: { video_decode: "enabled", "bad name": "x", x: "Nova Star" },
    metrics: [
      {
        type: "Tab",
        name: "Secret window",
        cpu: { percentCPUUsage: 3 },
        memory: { workingSetSize: 204800 },
      },
      { type: "Evil", cpu: {}, memory: {} },
    ],
  };
  const page = {
    room: { members: 3, text: 2, voice: "Lounge", title: "Hideout" },
    devices: { audioinput: 2, audiooutput: "USB Nova", videoinput: 1 },
    settings: {
      noise: true,
      input: "deviceid",
      mode: "Nova",
      gain: 1.5,
      globalTalk: "F8",
      __proto__: { x: 1 },
    },
    check: {
      rows: [
        { id: "udp", status: "bad", code: "blocked", text: "Nova" },
        { id: "udp", status: "bad", code: "Nova" },
        { id: "constructor", status: "bad", code: "name" },
        null,
      ],
      host: 12.4,
      peers: [
        { look: "good", path: "direct", rtt: 20, loss: 0.002, name: "Nova" },
        { look: "Nova", path: "Nova", rtt: "Nova" },
        null,
      ],
    },
  };
  const { text } = report.build({
    system,
    page,
    crashes: [
      {
        time: "2026-12-21T10:11:12Z",
        kind: "render-process-gone",
        reason: "oom",
        code: 5,
        version: "1.0.0",
      },
      { time: "Nova", kind: "Nova said hi", reason: "open /home/nova/x" },
      { time: 1e99, kind: {}, code: "Nova", version: "Nova" },
      "Nova",
    ],
    update: {
      current: { v: "0.9.0", name: "Nova" },
      update: { from: "0.9.1", to: { v: "Nova" }, starts: 2, installs: "Nova" },
      bad: ["0.8.8", "/home/nova/u"],
      notice: { kind: "Nova" },
    },
  });
  assert.doesNotMatch(text, /nova|secret|hideout|lounge|deviceid|F8|proto/i);
  for (const part of [
    "Sugar: 1.0.0",
    "Processor: AMD Ryzen 7 5800X",
    "System version: 6.8.0\n",
    "window × 1: 3.0% CPU, 200 MB",
    "Members: 3",
    "Microphones: 2",
    "udp: bad, blocked",
    "Person 1: good, direct, 20 ms, 0.2% lost",
    "noise: yes",
    "2026-12-21 10:11 UTC · render-process-gone · oom · code 5 · 1.0.0",
    "From: 0.9.1",
    "Last updated to: 0.9.0",
    "Starts tried: 2",
    "Did not work: 0.8.8\n",
  ])
    assert(text.includes(part), part + " is missing from\n" + text);
  for (const odd of [{}, { room: 5, check: 7, settings: [] }])
    report.build({ system: { ...system, metrics: [] }, page: odd });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "report-"));
  const file = path.join(dir, "crash-log.json");
  assert.deepEqual(report.crashLines(report.readJSON(file)), ["None recorded"]);
  for (const bad of ["{oops", '"text"', "{}", "x".repeat(2000000)]) {
    fs.writeFileSync(file, bad);
    assert.match(report.crashLines(report.readJSON(file))[0], /could not/);
  }
  // The files as crash recovery and the updater really write them.
  const guard = require("./app/update-guard");
  const next = {
    v: "1.0.1",
    name: "Sugar-1.0.1-amd64.deb",
    hash: "a".repeat(64),
    size: 5,
  };
  assert.equal(guard.begin(dir, "1.0.0", next).update.installs, 1);
  const entry = (kind, reason) => ({
    time: "2026-12-21T10:11:12Z",
    kind,
    reason,
    code: null,
    version: "1.0.0",
  });
  fs.writeFileSync(
    file,
    JSON.stringify([
      entry("main", "ENOENT room.js:120"),
      entry("main", "closed unexpectedly"),
      entry("unresponsive", "not responding"),
      entry("main", "Nova was here"),
    ]),
  );
  const crashes = require("./app/lifecycle").crashLog({ getPath: () => dir });
  assert.equal(crashes.length, 4);
  const real = report.build({
    system,
    page: {},
    crashes,
    update: report.readJSON(path.join(dir, "update-state.json")),
  }).text;
  for (const part of [
    "From: 1.0.0",
    "To: 1.0.1",
    "Installations tried: 1",
    "main · ENOENT room.js:120",
    "main · closed unexpectedly",
    "unresponsive · not responding",
    "main · details left out",
  ])
    assert(real.includes(part), part + " is missing from\n" + real);
  fs.rmSync(dir, { recursive: true });
  console.log("Report allowlist passed");
}

/* grades */
{
  const { rate, smoother, recentLoss, describe, read } = quality;
  assert.equal(rate({ rtt: 24, loss: null }), "good");
  assert.equal(rate({ rtt: 91 }), "fair");
  assert.equal(rate({ rtt: 201 }), "poor");
  assert.equal(rate({ rtt: 20, loss: 0.05 }), "poor");
  assert.equal(rate({ rtt: null }), null);
  let time = 0;
  const run = (f, ...list) =>
    list.map((rtt) => f({ rtt, loss: 0 }, (time += 5000)).level);
  assert.deepEqual(run(smoother(), 20, 300, 20, 20, 300, 300, 20, 20), [
    "good",
    "good",
    "good",
    "good",
    "good",
    "poor",
    "poor",
    "good",
  ]);
  // Around a limit the grade settles instead of alternating.
  const edge = run(smoother(), 85, 95, 85, 95, 95, 85, 85, 95, 85, 85);
  assert(edge.filter((g, i) => i && g !== edge[i - 1]).length <= 1, edge);
  // Faster polling, as in the Stats dialog, does not make it jumpier.
  const fast = smoother();
  fast({ rtt: 20, loss: 0 }, 0);
  for (const t of [1000, 2000, 3000])
    assert.equal(fast({ rtt: 900, loss: 0 }, t).level, "good");
  // Loss counts only the last seconds, not the whole call.
  const h = [];
  recentLoss(h, { time: 0, lost: 500, got: 1000 });
  assert.equal(recentLoss(h, { time: 5000, lost: 500, got: 1250 }), 0);
  assert.equal(recentLoss(h, { time: 10000, lost: 525, got: 1475 }), 0.1);
  assert.equal(recentLoss(h, { time: 15000, lost: 525, got: 1480 }), null);
  assert.equal(recentLoss(h, { time: 20000, lost: 0, got: 3 }), null);
  const s = { up: true, level: "good", rtt: 24.2, path: "direct", loss: 0 };
  assert.equal(describe(s).text, "Good connection, 24 ms");
  assert.deepEqual(
    describe({ ...s, path: "host", level: "poor", loss: 0.07 }),
    {
      look: "poor",
      hosted: true,
      text: "Weak connection through the host, 24 ms, 7% lost",
    },
  );
  assert.equal(describe().look, "measuring");
  assert.equal(describe({ since: 0 }, false, 5000).look, "measuring");
  assert.equal(describe({ since: 0 }, false, 21000).look, "none");
  assert.equal(describe({ level: null }, true), null);
  const stats = new Map(
    [
      { id: "t", type: "transport", selectedCandidatePairId: "p2" },
      {
        id: "p1",
        type: "candidate-pair",
        state: "succeeded",
        nominated: true,
        currentRoundTripTime: 1,
      },
      {
        id: "p2",
        type: "candidate-pair",
        currentRoundTripTime: 0.03,
        remoteCandidateId: "r",
        localCandidateId: "l",
      },
      { id: "r", address: "10.0.0.1", port: 5, candidateType: "host" },
      { id: "l", candidateType: "relay" },
    ].map((x) => [x.id, x]),
  );
  assert.equal(read(stats).path, "turn");
  assert.equal(read(stats, { address: "10.0.0.1", port: 5 }).path, "host");
  assert.equal(read(stats).rtt, 30);
  assert.equal(read(new Map()).path, null);
  console.log("Grades passed");
}

/* explanations */
{
  const { judgeConnection: judge, connectionSummary: sum } = diag;
  const well = {
    internet: { adapters: true, ok: true },
    udp: { answered: 2, silent: 0, nat: "easy" },
    relay: { total: 4, reached: 4, why: [] },
    ipv6: { has: false, ok: false },
    turn: null,
    hosting: null,
    host: null,
    peers: null,
  };
  const at = (facts, id) => judge(facts).find((r) => r.id === id);
  const dead = { total: 4, reached: 0, why: Array(4).fill("timeout") };
  const quiet = { answered: 0, silent: 2, nat: null };
  assert.equal(sum(judge(well)), "Your connection looks good.");
  assert.match(sum(judge({})), /Checking/);
  // Silence only means blocked once something else got through.
  assert.equal(at({ udp: quiet }, "udp").status, "pending");
  assert.equal(at({ ...well, udp: quiet }, "udp").code, "blocked");
  const cut = {
    ...well,
    internet: { adapters: true, ok: false, why: "name" },
    udp: { answered: 0, silent: 0, nat: null },
    relay: dead,
    ipv6: { has: true, ok: false },
    turn: { ok: false, why: "silent" },
  };
  for (const id of ["udp", "nat", "relay", "ipv6", "turn"])
    assert.equal(at(cut, id).status, "unknown", id);
  assert.match(sum(judge(cut)), /offline/);
  assert.equal(
    at({ ...well, udp: { answered: 0, silent: 1, nat: null } }, "udp").status,
    "unknown",
  );
  assert.equal(
    at({ ...well, internet: { adapters: true, ok: false } }, "internet").code,
    "partly",
  );
  assert.equal(at({ ...well, relay: dead }, "relay").status, "bad");
  assert.equal(
    at({ ...well, relay: { ...dead, why: ["certificate"] } }, "relay").code,
    "intercepted",
  );
  assert.match(sum(judge({ ...well, relay: dead })), /invites/);
  // Try many combinations. Every code must be allowed in the report.
  const pick = {
    internet: [
      { ok: true },
      { adapters: false },
      { adapters: true, why: "name" },
      { adapters: true, why: "timeout" },
    ],
    udp: [
      well.udp,
      { answered: 2, nat: "open" },
      { answered: 2, nat: "strict" },
      { answered: 1, nat: null },
      quiet,
      { answered: 0, silent: 1, nat: null },
      { answered: 0, silent: 2, denied: true, nat: null },
    ],
    relay: [
      well.relay,
      { total: 4, reached: 1, why: ["", "timeout"] },
      dead,
      { ...dead, why: ["certificate"] },
    ],
    ipv6: [{ has: true, ok: true }, { has: true }, { has: false }],
    turn: [
      null,
      { ok: true },
      ...["login", "setup", "silent"].map((why) => ({ why })),
    ],
    hosting: [
      null,
      { port: 1, listening: false, lan: [] },
      { port: 1, listening: true, lan: [] },
      { port: 1, listening: true, lan: [{ address: "a", ok: false }] },
      { port: 1, listening: true, lan: [{ address: "a", ok: true }] },
    ],
    host: [
      null,
      { ms: null, level: null },
      ...["good", "fair", "poor"].map((level) => ({ ms: 9, level })),
    ],
    peers: [
      null,
      [],
      ...["good", "fair", "poor", "none", "measuring"].map((look) => [
        { look, path: "direct" },
      ]),
      [{ look: "good", path: "host" }],
    ],
  };
  const seen = new Set();
  for (const a of pick.internet)
    for (const b of pick.udp)
      for (const c of pick.relay)
        for (let i = 0; i < 8; i++) {
          const f = { internet: a, udp: b, relay: c };
          for (const k of ["ipv6", "turn", "hosting", "host", "peers"])
            f[k] = pick[k][i % pick[k].length];
          const rows = judge(f);
          assert(sum(rows).endsWith("."));
          for (const r of rows) {
            seen.add(r.id + "/" + r.code);
            assert.notEqual(r.status, "pending");
            assert(report.checks[r.id].includes(r.code), r.id + " " + r.code);
            assert(diag.checkTitles[r.id] && r.text.endsWith("."), r.text);
            assert(
              !/[\u2013\u2014]|undefined|null/.test(r.text + (r.help ?? "")),
            );
          }
        }
  for (const [id, codes] of Object.entries(report.checks))
    for (const code of codes)
      assert(seen.has(id + "/" + code), "Never shown: " + id + " " + code);
  assert.match(diag.closedText("refused"), /^Disconnected\. .*port/);
  for (const odd of [undefined, "constructor", "Nova"])
    assert.match(diag.closedText(odd), /Check the invite, host and firewall/);
  console.log("Explanations passed");
}

(async () => {
  /* real sockets against local servers */
  const stun = (answer) =>
    new Promise((ok) => {
      const s = dgram.createSocket("udp4");
      s.on("message", (b, src) => answer(s, b, src));
      s.bind(0, "127.0.0.1", () => ok({ s, port: s.address().port }));
    });
  const reply =
    (address, port, xor = true) =>
    (s, b, src) => {
      const out = Buffer.alloc(32);
      out.writeUInt16BE(0x101);
      out.writeUInt16BE(12, 2);
      b.copy(out, 4, 4, 20);
      out.writeUInt16BE(xor ? 0x20 : 1, 20);
      out.writeUInt16BE(8, 22);
      out[25] = 1;
      out.writeUInt16BE((port || src.port) ^ (xor ? 0x2112 : 0), 26);
      address
        .split(".")
        .forEach((n, i) => (out[28 + i] = n ^ (xor ? out[4 + i] : 0)));
      s.send(Buffer.from("junk"), src.port, src.address);
      s.send(out, src.port, src.address);
    };
  const make = (stunPorts, more = {}) =>
    probe.probes({
      limit: 1500,
      interfaces: () => ({
        x: [{ internal: false, family: "IPv4", address: "10.77.0.2" }],
      }),
      to: {
        web: { host: "127.0.0.1", port: 1 },
        stun: stunPorts.map((port) => ({ host: "127.0.0.1", port })),
        relays: [{ host: "127.0.0.1", port: 1 }],
      },
      ...more,
    }).steps;
  const one = await stun(reply("203.0.113.9", 5000)),
    two = await stun(reply("203.0.113.9", 5000, false)),
    other = await stun(reply("203.0.113.9", 6000)),
    own = await stun(reply("10.77.0.2")),
    mute = await stun(() => {}),
    // Answers only the second time, like a lossy line.
    lossy = await stun(
      (
        (n) =>
        (...a) =>
          ++n > 1 && reply("203.0.113.9", 5000)(...a)
      )(0),
    );
  const nat = async (...list) => make(list.map((x) => x.port)).udp(never);
  assert.equal((await nat(one, two)).nat, "easy");
  assert.equal((await nat(one, other)).nat, "strict");
  assert.equal((await nat(own, own)).nat, "open");
  assert.equal((await nat(one, lossy)).nat, "easy");
  const half = await nat(one, mute);
  assert.deepEqual([half.answered, half.silent, half.nat], [1, 1, null]);
  assert(!JSON.stringify(await nat(one, two)).includes("203.0"));
  const none = await nat(mute, mute);
  assert.deepEqual([none.answered, none.silent], [0, 2]);
  const bad = Buffer.alloc(40);
  for (let i = 0; i < 3000; i++) {
    require("node:crypto").randomFillSync(bad);
    bad.writeUInt16BE(0x101);
    bad.writeUInt16BE(i % 24, 2);
    probe.stunAnswer(bad, bad);
  }
  // Stopping ends a waiting probe at once.
  const stop = new AbortController(),
    began = Date.now();
  setTimeout(() => stop.abort(), 100);
  await make([mute.port, mute.port]).udp(stop.signal);
  await make([mute.port]).internet(stop.signal);
  assert(Date.now() - began < 700);
  assert.deepEqual(await make([]).internet(never), {
    adapters: true,
    ok: false,
    why: "refused",
  });
  // A name lookup that never ends still has a limit.
  const stuck = make([], { dns: { lookup() {} } });
  assert.equal((await stuck.internet(never)).why, "name");
  assert.equal(
    (await make([], { interfaces: () => ({}) }).internet(never)).adapters,
    false,
  );
  // Something that is not TLS on the relay port.
  const plain = net.createServer((s) => {
    s.on("error", () => {});
    s.end("hello");
  });
  await new Promise((ok) => plain.listen(0, "127.0.0.1", ok));
  const port = plain.address().port;
  const wrong = await make([], {
    to: { relays: [{ host: "127.0.0.1", port }] },
  }).relay(never);
  assert.equal(wrong.reached, 0);
  const serving = await make([]).hosting(never, port);
  assert.equal(serving.listening, true);
  assert.deepEqual(serving.lan, [{ address: "10.77.0.2", ok: false }]);
  // The relay names must follow the iroh version in link/.
  if (fs.existsSync("link/Cargo.lock"))
    assert.match(
      fs.readFileSync("link/Cargo.lock", "utf8"),
      /name = "iroh"\r?\nversion = "0\.95\.1"/,
      "Check the relay names in app/probe.js after updating iroh",
    );
  console.log("Probes passed");

  /* why a connection ended */
  const invite = (host, port, pin = "A".repeat(64), secret = "b".repeat(64)) =>
    "sugar://" + host + ":" + port + "/" + pin + "/" + secret;
  const ended = (link, more = {}) =>
    new Promise((ok) => {
      const c = connect(
        link,
        "Mira",
        more.receive || (() => {}),
        ok,
        undefined,
        more.identity,
        undefined,
        undefined,
        more.latency,
      );
      more.client?.(c);
    });
  assert.equal(await ended(invite("127.0.0.1", 1)), "refused");
  assert.equal(await ended(invite("nowhere.invalid", 9)), "address");
  assert.equal(await ended(invite("127.0.0.1", port)), "notSugar");
  assert.equal(lostReason({ stage: "", code: "", slow: true }), "timeout");
  assert.equal(lostReason({ stage: "secure", code: "", slow: true }), "silent");
  assert.equal(lostReason({ stage: "", code: "EHOSTUNREACH" }), "unreachable");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "reasons-"));
  const room = await rooms(root).host({
    title: "Reasons",
    name: "Mira",
    port: 47971,
  });
  try {
    const good = room.invite("127.0.0.1");
    const [, , , pin] = good.split("/");
    assert.equal(await ended(invite("127.0.0.1", 47971)), "certificate");
    assert.equal(await ended(invite("127.0.0.1", 47971, pin)), "refusedInvite");
    let client, ms;
    const over = ended(good, {
      identity: "c".repeat(64),
      client: (c) => (client = c),
      latency: (n) => (ms ??= n),
      receive: (m) => {
        assert.notEqual(m.type, "pong");
        if (m.type === "welcome") client.ping();
      },
    });
    while (ms === undefined) await new Promise((r) => setTimeout(r, 20));
    assert(ms >= 0 && ms < 2000);
    room.close();
    assert.equal(await over, "lost");
  } finally {
    room.close();
    await room.exited;
    fs.rmSync(root, { recursive: true, force: true });
  }
  plain.close();
  for (const x of [one, two, other, own, mute, lossy]) x.s.close();
  console.log("Disconnect reasons and ping passed");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

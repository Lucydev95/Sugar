"use strict";
// Three desktop clients: signal icons on a good, lossy and dead network, the
// connection check without internet, and a saved report without secrets.
// Set SHOT to a folder to save pictures. Needs its own network namespace.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const apps = [],
  dirs = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(name) {
  const dir = path.resolve("tmp" + process.pid + apps.length);
  dirs.push(dir);
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + dir,
    ],
    timeout: 40000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => {
    console.log(name, e.message);
    process.exitCode = 1;
  });
  await p.waitForFunction(() => document.readyState === "complete");
  await p.fill("#nickname", name);
  return p;
}
const shot = (p, name) =>
  process.env.SHOT && p.screenshot({ path: process.env.SHOT + "/" + name });
const signal = (p, name, where = "#members") =>
  p.evaluate(
    ([name, where]) => {
      const row = [
          ...document.querySelectorAll(where + " [data-speaker]"),
        ].find((r) => r.textContent.includes(name)),
        s = row?.querySelector(".signal");
      return (
        s && {
          look: s.dataset.look,
          title: s.title,
          label: s.getAttribute("aria-label"),
          role: s.getAttribute("role"),
          on: s.querySelectorAll(".on").length,
          count: row.querySelectorAll(".signal").length,
        }
      );
    },
    [name, where],
  );
async function until(what, fn, ok, limit = 45000) {
  const end = Date.now() + limit;
  for (;;) {
    const v = await fn();
    if (ok(v)) return v;
    assert(Date.now() < end, what + ": " + JSON.stringify(v));
    await wait(300);
  }
}
const iptables = (...args) => {
  try {
    execFileSync("iptables", args, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
};
(async () => {
  const a = await open("Mirabel"),
    b = await open("Novastar"),
    c = await open("Zoë 🦊");

  /* join errors, outside a room */
  await b.click("#join");
  await b.fill(
    "#url",
    "sugar://127.0.0.1:47999/" + "A".repeat(64) + "/" + "b".repeat(64),
  );
  await b.click("#start");
  await b.waitForFunction(() =>
    /no server is open/.test($("hint").textContent),
  );
  assert.match(await b.textContent("#toast"), /^Disconnected\. .*Ask the host/);
  await b.fill(
    "#url",
    "sugar://nowhere.invalid:47999/" + "A".repeat(64) + "/" + "b".repeat(64),
  );
  await b.click("#start");
  await b.waitForFunction(() =>
    /No computer was found/.test($("hint").textContent),
  );
  console.log("Join errors passed");

  /* the check in Settings, without internet */
  await b.click("#setupOptions");
  await b.getByText("Network & updates", { exact: true }).click();
  await b.fill("#relayURL", "turn:127.0.0.1:9");
  await b.evaluate(() => {
    window.asked = [];
    relay = {
      server: {
        urls: "turn:127.0.0.1:9",
        username: "turnuser77",
        credential: "turnpass88",
      },
      only: false,
    };
  });
  assert.match(
    await b.innerText(".connectionTools"),
    /github\.com.*stun\.cloudflare\.com/s,
  );
  assert.equal(await b.locator(".checkList").count(), 0, "It ran by itself");
  await b.click("#checkConnection");
  await b.waitForFunction(() =>
    /offline/.test(document.querySelector(".checkSummary").textContent),
  );
  const rows = await b.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll(".checkList section")].map((r) => [
        r.dataset.check,
        r.dataset.status + " " + r.innerText,
      ]),
    ),
  );
  assert.match(rows.internet, /^bad .*could not be looked up/s);
  for (const id of ["udp", "nat", "relay"])
    assert.match(rows[id], /^unknown .*Could not tell/s, id);
  assert.match(rows.turn, /^unknown .*offline/s);
  assert(!("host" in rows) && !("hosting" in rows) && !("peers" in rows));
  // Settings that were not saved yet are still there.
  assert.equal(await b.inputValue("#relayURL"), "turn:127.0.0.1:9");
  await shot(b, "check-offline.png");
  // Closing the dialog stops a running check.
  await b.waitForFunction(() => !$("checkConnection").disabled);
  await b.evaluate(() => (window.lastCheckWas = lastCheck));
  await b.click("#checkConnection");
  await b.click("#close");
  await wait(800);
  assert(await b.evaluate(() => lastCheck === lastCheckWas));
  console.log("Check without internet passed");

  /* a room full of things that must stay private */
  await a.fill("#title", "Velvet Hideout");
  await a.fill("#port", "47973");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  for (const p of [b, c]) {
    if (p === c) await p.click("#join");
    await p.fill("#url", invite);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  for (const p of [a, b, c])
    await p.waitForFunction(
      () =>
        peers.size === 2 &&
        [...peers.values()].every((x) => x.dc?.readyState === "open"),
    );
  await a.evaluate(() => {
    api.send({ type: "channel", key: "text", value: "whispers" });
    api.send({ type: "channel", key: "voice", value: "Basement" });
  });
  await a.waitForFunction(() => meta.voice.includes("Basement"));

  const good = await until(
    "good icon",
    () => signal(a, "Novastar"),
    (s) => s?.look === "good",
  );
  assert.match(good.title, /^Good connection, \d+ ms$/);
  assert.deepEqual(
    [good.label, good.role, good.on, good.count],
    [good.title, "img", 3, 1],
  );
  // The host has no connection to itself. A guest sees its own to the host.
  assert.equal(await signal(a, "(you)"), null);
  const own = await until(
    "own icon",
    () => signal(b, "(you)"),
    (s) => s?.look === "good",
  );
  assert.match(own.title, /^Good connection to the host, \d+ ms$/);
  // Redrawing the list keeps it, and an unchanged grade changes nothing.
  await a.evaluate(() => roster());
  assert.equal((await signal(a, "Novastar")).look, "good");
  const same = await a.evaluate(async () => {
    const icons = () => [...document.querySelectorAll(".signal svg")];
    const before = icons();
    await linkQuality.tick();
    await linkQuality.tick();
    return before.length === 2 && icons().every((x, i) => x === before[i]);
  });
  assert(same, "Icons were rebuilt");
  console.log("Icons in the member list passed");

  /* nothing is measured while nobody can see it */
  const reads = () =>
    a.evaluate(async () => {
      let n = 0;
      const p = [...peers.values()][0].pc,
        real = p.getStats;
      p.getStats = (...x) => (n++, real.apply(p, x));
      await new Promise((r) => setTimeout(r, 6000));
      delete p.getStats;
      return n;
    });
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].hide(),
  );
  assert.equal(await reads(), 0);
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].show(),
  );
  const seen = await reads();
  assert(seen >= 1 && seen <= 2, "Polled " + seen + " times in 6 seconds");
  console.log("Polling only while visible passed");

  /* real packet loss, then no direct traffic at all */
  for (const p of [a, b]) await p.click('[data-room="Lounge"]');
  await until(
    "voice row icon",
    () => signal(a, "Novastar", "#people"),
    (s) => s?.look === "good" && s.count === 1,
  );
  await shot(a, "icons-good.png");
  const lossy = "-m statistic --mode random --probability 0.25 -j DROP".split(
    " ",
  );
  if (iptables("-A", "INPUT", "-p", "udp", ...lossy)) {
    const weak = await until(
      "weak icon",
      () => signal(a, "Novastar", "#people"),
      (s) => s?.look === "poor",
      60000,
    );
    assert.match(weak.title, /^Weak connection, \d+ ms, \d+% lost$/);
    assert.equal(weak.on, 1);
    await shot(a, "icons-weak.png");
    await a.click("#health");
    await a.waitForFunction(() =>
      /Direct · Weak · RTT \d+ ms · Loss, last 5 s \d/.test(
        document.querySelector(".telemetry").innerText,
      ),
    );
    await shot(a, "stats.png");
    await a.click("#close");
    iptables("-F");
    await until(
      "recovered icon",
      () => signal(a, "Novastar", "#people"),
      (s) => s?.look === "good",
      60000,
    );
    console.log("Real packet loss passed", weak.title);
    iptables("-A", "INPUT", "-p", "udp", "-j", "DROP");
    const none = await until(
      "dead icon",
      () => signal(a, "Novastar"),
      (s) => s?.look === "none",
      90000,
    );
    assert.match(none.title, /Chat goes through the host/);
    await shot(a, "icons-none.png");
    iptables("-F");
    await until(
      "icon after the network returned",
      () => signal(a, "Novastar"),
      (s) => s?.look === "good",
      90000,
    );
    console.log("Lost and restored direct traffic passed");
  } else console.log("SKIPPED real packet loss: iptables is unavailable");
  // Through the host, and a slow host. Delay can't be simulated here.
  await a.evaluate(() => {
    const [id, { pc }] = [...peers][0];
    pc.getStats = async () =>
      new Map([
        [
          "p",
          {
            id: "p",
            type: "candidate-pair",
            state: "succeeded",
            nominated: true,
            currentRoundTripTime: 0.12,
            timestamp: 1,
            remoteCandidateId: "r",
          },
        ],
        ["r", { id: "r", address: "10.9.9.9", port: 4 }],
      ]);
    window.realRoute = peers.get(id).route;
    window.faked = peers.get(id);
    faked.route = { address: "10.9.9.9", port: 4 };
  });
  const name = await a.evaluate(() => faked.user.name);
  const via = await until(
    "through the host",
    () => signal(a, name),
    (s) => s?.look === "fair hosted",
  );
  assert.equal(via.title, "Fair connection through the host, 120 ms");
  await shot(a, "icons-hosted.png");
  await a.evaluate(() => {
    delete faked.pc.getStats;
    faked.route = realRoute;
  });
  // Someone in the list without a connection object, and odd latency events.
  await b.evaluate(() => {
    users.push({ id: "ghost", name: "Ghost", voice: true, zone: "Nowhere" });
    roster();
    for (const x of ["9", NaN, -1, null, {}]) linkQuality.latency(x);
    users.pop();
    roster();
  });
  console.log("Icon through the host passed");

  /* the check in a room, from Stats */
  await a.click("#health");
  await a.click("#checkConnection");
  await a.waitForFunction(
    () => $("makeReport") && lastCheck && !$("checkConnection").disabled,
  );
  const inside = await a.innerText(".checkList");
  assert.match(inside, /running on port 47973.*10\.9\.0\.1/s);
  assert.match(inside, /Novastar: (Good|Fair|Weak) connection/);
  assert(!inside.includes("Connection to the host"));
  await shot(a, "check-hosting.png");
  await a.click("#close");
  await b.click("#health");
  await b.click("#checkConnection");
  await b.waitForFunction(() => lastCheck?.host > 0);
  assert.match(await b.innerText(".checkList"), /Connection to the host\s+Good/);

  /* the report */
  fs.writeFileSync(
    path.join(dirs[1], "crash-log.json"),
    JSON.stringify([
      {
        time: Date.now(),
        kind: "render-process-gone",
        reason: "oom",
        code: 9,
        version: "1.0.0",
      },
      { time: 5, kind: "Novastar", reason: "at " + os.homedir() + "/x.js" },
    ]),
  );
  fs.writeFileSync(path.join(dirs[1], "update-state.json"), "{broken");
  await b.evaluate(() => {
    prefs.input = "device-secret-id";
    api.send({
      type: "chat",
      channel: "general",
      id: crypto.randomUUID(),
      text: "meet at the docks",
    });
  });
  await b.click("#makeReport");
  await b.waitForSelector("#reportText");
  const text = await b.evaluate(() => $("reportText").textContent);
  await shot(b, "report.png");
  const file = path.resolve("saved-report.txt");
  await apps[1].evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ canceled: true });
    global.saveTo = () =>
      (dialog.showSaveDialog = async () => ({ filePath: file }));
  }, file);
  await b.click("#saveReport");
  await wait(300);
  assert(!fs.existsSync(file));
  await apps[1].evaluate(() => saveTo());
  await b.click("#saveReport");
  await b.getByText("Report saved.").waitFor();
  const saved = fs.readFileSync(file, "utf8");
  assert.equal(saved, text, "The saved report is not the one shown");
  await b.click("#copyReport");
  await b.getByText("Report copied.").waitFor();
  assert.equal(
    await apps[1].evaluate(({ clipboard }) => clipboard.readText()),
    text,
  );

  const labels = await b.evaluate(async () =>
    (await navigator.mediaDevices.enumerateDevices()).flatMap((d) => [
      d.label,
      d.deviceId,
      d.groupId,
    ]),
  );
  const [, , , pin, secret] = invite.split("/");
  const ids = await b.evaluate(() => users.map((u) => u.id));
  const secrets = [
    "Mirabel",
    "Novastar",
    "Zoë",
    "🦊",
    "Velvet",
    "Hideout",
    "whispers",
    "Basement",
    "Lounge",
    "off-topic",
    "docks",
    "turnuser77",
    "turnpass88",
    "device-secret-id",
    "127.0.0",
    "10.9.",
    "47973",
    "sugar://",
    pin,
    secret,
    pin.slice(0, 16),
    ...ids,
    ...labels.filter((l) => l.length > 3 && l !== "default"),
    os.hostname(),
    os.homedir(),
    dirs[1],
    "/home",
    ...Object.values(os.networkInterfaces())
      .flat()
      .flatMap((i) => [i.address, i.mac]),
  ];
  for (const s of secrets)
    assert(!saved.toLowerCase().includes(s.toLowerCase()), "Found " + s);
  for (const part of [
    /Sugar: \d+\.\d+\.\d+/,
    /Electron: 45/,
    /Cores: \d/,
    /Graphics: \S/,
    /window × 1: .*MB/,
    /Role: guest/,
    /Members: 3/,
    /Text channels: 4/,
    /Microphones: \d/,
    /internet: bad, no-names/,
    /Person 2: \w+, direct, \d+ ms/,
    /render-process-gone · oom · code 9 · 0\.9\.1/,
    /unknown kind|\[removed\]/,
    /Last update\n  Its record could not be read/,
  ])
    assert.match(saved, part);
  console.log(saved);
  console.log("Report without secrets passed");

  /* leaving stops the measuring and the disconnect says why */
  await b.click("#close");
  await a.evaluate(() => leave());
  await c.waitForFunction(() => /Reconnecting/.test($("heading").textContent));
  await c.evaluate(() => $("modal").close());
  assert.equal(
    await c.evaluate(async () => {
      await linkQuality.tick();
      return document.querySelectorAll("#home .signal").length;
    }),
    0,
  );
  console.log("Leaving passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    iptables("-F");
    for (const x of apps.reverse()) await x.close().catch(() => {});
    process.exit();
  });

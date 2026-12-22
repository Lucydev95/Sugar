// Mic test playback and headset switching with real (virtual) audio devices.
const { _electron } = require("playwright"),
  assert = require("node:assert");
const { execFileSync, spawn } = require("node:child_process");
const apps = [];
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    console.log(i, e.message);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova"][i]);
  return p;
}
const pactl = (...args) => execFileSync("pactl", args).toString().trim();
const described = (name) =>
  "device.description='" + name.replace(/ /g, "\\ ") + "'";
const addOutput = (id, name) =>
  pactl(
    "load-module",
    "module-null-sink",
    "sink_name=" + id,
    "sink_properties=" + described(name),
  );
const addMic = (id, name) =>
  pactl(
    "load-module",
    "module-remap-source",
    "source_name=" + id,
    "master=m1.monitor",
    "source_properties=" + described(name),
  );
// Level of what an output really plays, 0 to 1.
async function heard(sink, ms = 700) {
  const rec = spawn("parec", [
    "--device=" + sink + ".monitor",
    "--rate=48000",
    "--channels=1",
    "--format=s16le",
    "--latency-msec=20",
  ]);
  const chunks = [];
  rec.stdout.on("data", (b) => chunks.push(b));
  await new Promise((r) => setTimeout(r, ms + 300));
  rec.kill();
  const buf = Buffer.concat(chunks);
  let sum = 0,
    n = 0;
  for (let i = 0; i + 1 < buf.length; i += 2, n++)
    sum += (buf.readInt16LE(i) / 32768) ** 2;
  assert(n > 9600, "recording is too short");
  return Math.sqrt(sum / n);
}
const settle = (p, ms = 400) => p.waitForTimeout(ms);
async function set(p, id, value) {
  await p.locator("#" + id).evaluate((r, v) => {
    r.value = v;
    r.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}
async function openSettings(p) {
  await p.click((await p.isVisible("#options")) ? "#options" : "#setupOptions");
  await p.waitForSelector("#input option:nth-child(4)", { state: "attached" });
}
async function save(p) {
  await p.click("#save");
  await p.waitForFunction(() => !$("modal").open);
}
const startTest = async (p) => {
  await p.click("#testMic");
  await p.waitForFunction(() => document.querySelector("meter").value > 0.1);
};
const named = (p, kind) =>
  p.evaluate(
    async (kind) =>
      (await navigator.mediaDevices.enumerateDevices()).find(
        (d) => d.kind === "audio" + kind && d.deviceId === prefs[kind],
      )?.label || prefs[kind],
    kind,
  );
const stored = (p) => p.evaluate(() => JSON.parse(localStorage.sugarPrefs));
const micLabel = (p) => p.evaluate(() => mic?.getAudioTracks()[0].label);

(async () => {
  const a = await open(1),
    b = await open(2);
  for (const p of [a, b]) {
    await openSettings(p);
    // Test tones are exactly what noise removal takes out.
    for (const id of ["denoise", "noise", "echo", "auto"])
      await p.click("#" + id);
    // Keep the listening side on one output while the other one switches.
    if (p === b) await p.click("#autoHeadset");
    await p.selectOption("#input", { label: "USB_Mic" });
    await p.selectOption("#output", {
      label: p === a ? "Headphones" : "Speakers",
    });
    await save(p);
  }

  await openSettings(a);
  await startTest(a);
  await settle(a);
  const full = await heard("phones");
  console.log("Playback level", full.toFixed(3));
  assert(full > 0.05);
  assert((await heard("speakers")) < 0.001, "played on the wrong output");
  await a.click("#micMonitor");
  await settle(a);
  assert((await heard("phones")) < 0.001);
  assert(await a.evaluate(() => document.querySelector("meter").value > 0.1));
  await a.click("#micMonitor");
  await set(a, "gain", 50);
  await settle(a);
  const half = await heard("phones");
  console.log("At half gain", half.toFixed(3));
  assert(Math.abs(half / full - 0.5) < 0.08);
  await set(a, "gain", 100);
  await set(a, "micLimit", 10);
  await a.waitForSelector("#testCut");
  await settle(a);
  assert((await heard("phones")) < 0.001);
  await a.click("#testMic");
  assert(await a.isHidden("#testCut"));
  await a.click("#testMic");
  await a.waitForSelector("#testCut");
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  await set(a, "micLimit", 75);
  await a.waitForSelector("#testCut", { state: "hidden" });
  await a.selectOption("#output", { label: "Speakers" });
  await a.selectOption("#input", { label: "Studio_Mic" });
  await a.click("#echo");
  await a.click("#echo");
  await settle(a, 1200);
  assert((await heard("phones")) < 0.001);
  assert((await heard("speakers")) > full * 0.7);
  await a.click(".tabs button:has-text('Screen sharing')");
  await settle(a);
  assert((await heard("speakers")) < 0.001);
  await a.click(".tabs button:has-text('Voice')");
  await startTest(a);
  await a.click("#close");
  await settle(a);
  assert((await heard("speakers")) < 0.001);
  assert.equal(await named(a, "input"), "USB_Mic");
  console.log(
    "Playback, output, hear yourself, gain, cutoff, live device changes and stopping passed",
  );

  await a.fill("#title", "Test room");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  const joinVoice = (p) => p.click('[data-room="Lounge"]');
  await joinVoice(b);
  await joinVoice(a);
  await b.waitForFunction(() => !![...peers.values()][0]?.guard);
  const listen = () =>
    b.evaluate(() => {
      const meter = context.createAnalyser(),
        values = new Float32Array(meter.fftSize);
      [...peers.values()][0].guard.connect(meter);
      window.quiet = 0;
      let silentSince = performance.now();
      window.peak = () => {
        meter.getFloatTimeDomainData(values);
        return Math.max(...values);
      };
      clearInterval(window.watcher);
      window.watcher = setInterval(() => {
        const now = performance.now();
        // A stopped context would repeat its last samples forever.
        const running = context.currentTime !== window.clock;
        window.clock = context.currentTime;
        if (running && peak() > 0.02) silentSince = now;
        quiet = Math.max(quiet, now - silentSince);
      }, 20);
    });
  await listen();
  const hears = () => b.waitForFunction(() => peak() > 0.05);
  const hearsNothing = async () => {
    await b.waitForFunction(() => peak() < 0.003);
    await b.evaluate(() => (quiet = 0));
    await settle(b, 800);
    assert(await b.evaluate(() => peak() < 0.003));
  };
  await hears();

  const live = () => a.evaluate(() => mic.getAudioTracks()[0].enabled);
  await openSettings(a);
  await startTest(a);
  await hearsNothing();
  assert((await heard("phones")) > 0.05);
  await a.click("#testMic");
  assert(await live());
  await hears();
  // Mute and deafen changed during a test survive it.
  await startTest(a);
  await a.evaluate(() => $("mic").click());
  await a.click("#testMic");
  assert(await a.evaluate(() => muted && !mic.getAudioTracks()[0].enabled));
  await startTest(a);
  await a.evaluate(() => $("mic").click());
  assert(!(await live()));
  await a.evaluate(() => $("deafen").click());
  await a.click("#close");
  assert(await a.evaluate(() => deaf && !muted));
  assert(!(await live()));
  await a.click("#deafen");
  assert(await live());
  await openSettings(a);
  await a.selectOption("#mode", "Hold");
  await save(a);
  await openSettings(a);
  await startTest(a);
  await a.click("#close");
  assert(!(await live()));
  await openSettings(a);
  await a.selectOption("#mode", "Open");
  await save(a);
  await hears();
  // Leaving the call during a test, then joining again.
  await openSettings(a);
  await startTest(a);
  await a.evaluate(() => $("voice").click());
  await settle(a);
  assert(await a.evaluate(() => !mic && testingMic && !muted && !deaf));
  assert((await heard("phones")) > 0.05);
  await a.click("#close");
  await joinVoice(a);
  await a.waitForFunction(() => mic?.getAudioTracks()[0].enabled);
  await b.waitForFunction(() => !![...peers.values()][0]?.guard);
  await listen();
  await hears();
  console.log("Mic test stays out of the room and restores the call passed");

  const id = await a.evaluate(() => prefs.input);
  let sink = addOutput("arctis", "Arctis 7 Headset");
  await a.waitForFunction(() =>
    $("toast").textContent.includes("Switched to Arctis 7"),
  );
  assert.equal(await named(a, "output"), "Arctis 7 Headset");
  assert.equal(await micLabel(a), "USB_Mic");
  let source = addMic("arctismic", "Arctis 7 Headset Microphone");
  await a.waitForFunction(() =>
    mic?.getAudioTracks()[0].label.startsWith("Arctis"),
  );
  await hears();
  assert(
    await a.evaluate(
      () =>
        context.sinkId === prefs.output &&
        [...peers.values()].every(
          (p) =>
            p.audio.sinkId === prefs.output && p.game.sinkId === prefs.output,
        ),
    ),
  );
  assert((await heard("arctis")) > 0.02, "friends are not on the headset");
  assert.equal((await stored(a)).input, id);
  // Saving something else keeps the switch temporary.
  await openSettings(a);
  assert.match(await a.innerText("#deviceNote"), /Using Arctis 7/);
  await set(a, "gain", 90);
  await save(a);
  assert.equal(await named(a, "output"), "Arctis 7 Headset");
  assert.equal((await stored(a)).input, id);
  await b.evaluate(() => (quiet = 0));
  pactl("unload-module", source);
  pactl("unload-module", sink);
  await a.waitForFunction(
    (id) =>
      prefs.input === id && mic?.getAudioTracks()[0].readyState === "live",
    id,
  );
  await a.waitForFunction(() => !detours.output && !detours.input);
  await hears();
  assert.equal(await micLabel(a), "USB_Mic");
  assert.equal(await named(a, "output"), "Headphones");
  console.log(
    "Connect, late mic, both directions and disconnect in a call passed. Longest silence after unplugging",
    Math.round(await b.evaluate(() => quiet)),
    "ms",
  );

  // Connecting with both parts present must not interrupt the call.
  await b.evaluate(() => (quiet = 0));
  source = addMic("arctismic", "Arctis 7 Headset Microphone");
  sink = addOutput("arctis", "Arctis 7 Headset");
  await a.waitForFunction(() =>
    mic?.getAudioTracks()[0].label.startsWith("Arctis"),
  );
  await settle(b, 800);
  const gap = await b.evaluate(() => quiet);
  console.log("Longest silence while connecting", Math.round(gap), "ms");
  assert(gap < 600);
  // A device picked by hand stays, through a reconnect too.
  await a.waitForFunction(() => detours.output);
  await openSettings(a);
  await a.selectOption("#input", { label: "Studio_Mic" });
  await a.selectOption("#output", { label: "Speakers" });
  await save(a);
  pactl("unload-module", source);
  pactl("unload-module", sink);
  await settle(a, 3500);
  assert.equal(await micLabel(a), "Studio_Mic");
  source = addMic("arctismic", "Arctis 7 Headset Microphone");
  sink = addOutput("arctis", "Arctis 7 Headset");
  await settle(a, 3500);
  assert.equal(await micLabel(a), "Studio_Mic");
  assert.equal(await named(a, "output"), "Speakers");
  await hears();
  console.log("Manual choice passed");

  // Switching off: headsets are ignored, but a lost mic never ends the call.
  await b.evaluate(() => clearInterval(watcher));
  await openSettings(b);
  const spare = addMic("spare", "Spare Headset");
  await b.waitForFunction(() =>
    [...$("input").options].some((o) => o.text === "Spare Headset"),
  );
  await b.selectOption("#input", { label: "Spare Headset" });
  await save(b);
  assert.equal(await micLabel(b), "Spare Headset");
  const spareOut = addOutput("spareout", "Spare Headset Output");
  await settle(b, 3500);
  assert.equal(await named(b, "output"), "Speakers");
  pactl("unload-module", spare);
  await b.waitForFunction(
    () => mic && !mic.getAudioTracks()[0].label.startsWith("Spare"),
  );
  assert(await b.evaluate(() => micAlive() && !$("voice").hidden));
  // The output going away must not stop the outgoing mic either.
  await openSettings(b);
  await b.selectOption("#output", { label: "Spare Headset Output" });
  await save(b);
  pactl("unload-module", spareOut);
  await settle(b, 5000);
  assert(
    await b.evaluate(async () => {
      const start = context.currentTime;
      await pause(500);
      return context.state === "running" && context.currentTime > start + 0.3;
    }),
  );
  // A mic that stops while still listed, and then no mic at all.
  const before = await b.evaluateHandle(() => mic);
  await b.evaluate(() => {
    mic.getAudioTracks()[0].stop();
    mic.getAudioTracks()[0].onended();
  });
  await b.waitForFunction((m) => mic && mic !== m && micAlive(), before);
  await b.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw Error("No microphone");
    };
    mic.getAudioTracks()[0].stop();
    mic.getAudioTracks()[0].onended();
  });
  await b.waitForFunction(() => !mic && $("voice").hidden);
  console.log(
    "Mic fallback with switching off, and hanging up without a mic passed",
  );

  // Outside a call, at startup, and with System default.
  await a.click("#voice");
  await a.reload();
  await a.waitForSelector("#setupOptions");
  await settle(a, 1500);
  assert.equal(await named(a, "output"), "Speakers");
  assert(await a.evaluate(() => knownDevices.length > 0));
  await openSettings(a);
  await a.selectOption("#input", "");
  await a.selectOption("#output", "");
  await save(a);
  pactl("unload-module", source);
  pactl("unload-module", sink);
  // Null sinks raise no event of their own.
  const nudge = async () => {
    await a.evaluate(() =>
      navigator.mediaDevices.dispatchEvent(new Event("devicechange")),
    );
    await settle(a, 900);
  };
  await nudge();
  sink = addOutput("arctis", "Arctis 7 Headset");
  source = addMic("arctismic", "Arctis 7 Headset Microphone");
  await nudge();
  assert.equal(await named(a, "output"), "Arctis 7 Headset");
  assert.equal(await named(a, "input"), "Arctis 7 Headset Microphone");
  assert.equal((await stored(a)).output, "");
  pactl("unload-module", source);
  pactl("unload-module", sink);
  await nudge();
  assert.equal(await a.evaluate(() => prefs.input + prefs.output), "");
  console.log("Startup, System default and switching outside a call passed");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    for (const app of apps) {
      const p = await app.firstWindow();
      console.log(
        await p
          .evaluate(() =>
            JSON.stringify([
              prefs.input,
              prefs.output,
              detours,
              $("toast").textContent,
              document.querySelector(".info[role=status]")?.textContent,
              mic?.getAudioTracks()[0].label,
            ]),
          )
          .catch((e) => e.message),
      );
    }
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

const { _electron } = require("playwright"),
  assert = require("node:assert");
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
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova"][i]);
  return p;
}
const exec = (...args) =>
  require("child_process")
    .execFileSync(...args)
    .toString();
const openSettings = async (p, id = "#options") => {
  await p.click(id);
  await p.waitForSelector("#input option:nth-child(4)", { state: "attached" });
};
async function set(p, id, value) {
  await p.locator("#" + id).evaluate((r, v) => {
    r.value = v;
    r.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}
async function save(p) {
  await p.click("#save");
  await p.waitForFunction(
    () =>
      !$("modal").open ||
      $("content")
        .querySelector(".info[role=status]")
        .textContent.startsWith("Could not"),
  );
  if (await p.isVisible("#modal"))
    throw Error(await p.innerText(".info[role=status]"));
}
(async () => {
  const a = await open(1),
    b = await open(2);
  await openSettings(a, "#setupOptions");
  await a.click('[title="Refresh devices"]');
  await a.waitForFunction(() =>
    document
      .querySelector(".info[role=status]")
      .textContent.includes("refreshed"),
  );
  // Noise removal covers the browser's filter and would take out test tones.
  assert(await a.isDisabled("#noise"));
  assert(await a.isChecked("#noise"));
  await a.click("#denoise");
  assert(await a.isDisabled("#clicks"));
  for (const id of ["auto", "echo", "noise", "hotkey", "joinMuted"])
    await a.click("#" + id);
  await a.click("#micMonitor");
  await a.click("#spatial");
  await a.selectOption("#voiceEffect", "robot");
  await a.selectOption("#voiceEffect", "none");
  for (const name of ["USB_Mic", "Studio_Mic"]) {
    await a.selectOption("#input", { label: name });
    await a.click("#testMic");
    await a.waitForFunction(() => document.querySelector("meter").value > 0.1);
    await a.click("#testMic");
    assert.equal(await a.locator("meter").evaluate((e) => e.value), 0);
  }
  console.log("Both live input meters passed");
  await a.selectOption("#output", { label: "Speakers" });
  await a.click("#testOutput");
  await a.waitForFunction(() =>
    document
      .querySelector(".info[role=status]")
      .textContent.includes("two notes"),
  );
  await a.selectOption("#mode", "Hold");
  for (const k of ["KeyB", "KeyX", "KeyV", "KeyT"])
    await a.selectOption("#key", k);
  for (const [id, n] of Object.entries({
    gain: 125,
    board: 36,
    volume: 62,
    streamVolume: 52,
  }))
    await set(a, id, n);
  await a.click(".tabs button:has-text('Screen sharing')");
  for (const [id, vals] of Object.entries({
    size: [2160, 1440, 1080, 720],
    fps: [120, 60, 30, 15],
    mbps: [50, 30, 15, 4, 8],
    priority: ["game", "detail", "motion"],
  }))
    for (const v of vals) await a.selectOption("#" + id, String(v));
  await a.click("#stats");
  await save(a);
  await a.reload();
  await a.waitForSelector("#setupOptions");
  assert(
    await a.evaluate(
      () =>
        prefs.gain === 125 &&
        prefs.volume === 62 &&
        prefs.board === 36 &&
        prefs.streamVolume === 52 &&
        prefs.size === 720 &&
        prefs.fps === 15 &&
        prefs.priority === "motion" &&
        prefs.mbps === 8 &&
        prefs.key === "KeyT" &&
        !prefs.denoise &&
        !prefs.noise &&
        prefs.clicks &&
        !prefs.micMonitor &&
        prefs.spatial &&
        prefs.autoHeadset &&
        !prefs.stats,
    ),
  );
  await a.fill("#nickname", "Mira");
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
  await b.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  await b.click('[data-room="Lounge"]');
  await a.click('[data-room="Lounge"]');
  await a.waitForFunction(() => mic && users.every((u) => u.voice));
  console.log("Settings persisted and both peers joined voice");
  assert(
    await a.evaluate(
      () =>
        muted &&
        !mic.getAudioTracks()[0].enabled &&
        mic.getAudioTracks()[0].label === "Studio_Mic" &&
        context.sinkId === prefs.output &&
        [...peers.values()][0].audio.sinkId === prefs.output,
    ),
  );
  assert(
    await apps[0].evaluate(({ globalShortcut }) =>
      globalShortcut.isRegistered("CommandOrControl+Shift+M"),
    ),
  );
  await b.bringToFront();
  exec("python3", ["ctrlmute.py"]);
  await a.waitForFunction(() => !muted);
  await a.bringToFront();
  await a.click("#server");
  await a.keyboard.down("t");
  await a.waitForFunction(() => mic.getAudioTracks()[0].enabled);
  await a.keyboard.up("t");
  await a.waitForFunction(() => !mic.getAudioTracks()[0].enabled);
  await a.click("#message");
  await a.keyboard.down("t");
  assert(!(await a.evaluate(() => holding)));
  await a.keyboard.up("t");
  await a.hover("#talk");
  await a.mouse.down();
  assert(await a.evaluate(() => mic.getAudioTracks()[0].enabled));
  await a.mouse.up();
  await a.waitForFunction(() => !holding);
  await a.click("#mic");
  assert(await a.evaluate(() => muted));
  await a.click("#mic");
  console.log(
    "Join muted, global shortcut, mic toggle, keyboard and pointer push to talk passed",
  );
  await openSettings(a);
  await a.selectOption("#input", { label: "USB_Mic" });
  await a.selectOption("#output", { label: "Headphones" });
  await a.selectOption("#mode", "Open");
  await save(a);
  await a
    .locator("#members .person")
    .filter({ hasText: "Nova" })
    .click({ button: "right" });
  await a.locator("#level").evaluate((r) => {
    r.value = 50;
    r.oninput();
  });
  await a.click("#close");
  assert(
    await a.evaluate(() => {
      const p = [...peers.values()][0],
        t = mic.getAudioTracks()[0];
      return (
        t.enabled &&
        t.label === "USB_Mic" &&
        p.audio.sinkId === prefs.output &&
        p.game.sinkId === prefs.output &&
        p.audio.volume === 0.31 &&
        p.game.volume === 0.52 &&
        Math.abs(boardGain.gain.value - 0.36) < 0.01 &&
        micGain.gain.value === 1.25 &&
        t.getSettings().echoCancellation === false &&
        t.getSettings().noiseSuppression === false &&
        t.getSettings().autoGainControl === false
      );
    }),
  );
  await a.click("#deafen");
  assert(
    await a.evaluate(
      () =>
        !mic.getAudioTracks()[0].enabled && [...peers.values()][0].audio.muted,
    ),
  );
  await a.click("#deafen");
  assert(
    await a.evaluate(
      () =>
        mic.getAudioTracks()[0].enabled && ![...peers.values()][0].audio.muted,
    ),
  );
  await b.waitForFunction(async () =>
    [...(await [...peers.values()][0].pc.getStats()).values()].some(
      (x) =>
        x.type === "inbound-rtp" &&
        x.kind === "audio" &&
        x.totalAudioEnergy > 0,
    ),
  );
  console.log(
    "Live switching, DSP, gains, member level, deafen and transmitted audio passed",
  );
  await openSettings(a);
  await a.click("#reset");
  assert(await a.isDisabled("#noise"));
  assert(await a.isEnabled("#clicks"));
  assert(await a.isDisabled("#key"));
  await save(a);
  assert(
    await a.evaluate(() =>
      Object.keys(defaults).every((k) => defaults[k] === prefs[k]),
    ),
  );
  await a.click("#voice");
  await a.waitForFunction(() => !mic);
  console.log("Defaults and voice cleanup passed");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    for (const app of apps) {
      const p = await app.firstWindow();
      console.log((await p.innerText("body")).slice(-400));
    }
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

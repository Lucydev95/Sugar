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
(async () => {
  const a = await open(1),
    b = await open(2);
  await a.fill("#title", "Test room");
  await a.fill("#port", "47829");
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
  await apps[0].evaluate(async ({ BrowserWindow }, file) => {
    const game = new BrowserWindow({
      width: 840,
      height: 500,
      autoHideMenuBar: true,
      backgroundColor: "#123456",
    });
    await game.loadFile(file);
  }, process.cwd() + "/game-fixture.html");
  await a.bringToFront();
  async function picker() {
    await a.evaluate(() => $("share").onclick());
    await a.waitForSelector("button[data-source]");
    assert(await a.isDisabled("#begin"));
    assert.equal(await a.inputValue("#shareAudio"), "");
  }
  await picker();
  await a.click("button:has-text('Games & windows')");
  await a.fill(".find input", "no such game");
  await a.waitForSelector(".sources small");
  await a.fill(".find input", "Orbit");
  await a.click("button:has-text('Refresh')");
  await a.waitForSelector("[title='Orbit Run']");
  assert((await a.innerText("[title='Orbit Run']")).includes("Detected game"));
  await a.fill(".find input", "Orbit");
  await a.click("[title='Orbit Run']");
  // This assertion inspects RTP sender limits. Auto can use a separate encoded video channel.
  await a.selectOption("#encoder", "webrtc");
  await a.selectOption("#size", "720");
  await a.selectOption("#fps", "15");
  await a.selectOption("#priority", "motion");
  await a.selectOption("#mbps", "8");
  await a.selectOption("#shareAudio", { label: "Input · GameAudio" });
  await a.click("#begin");
  await a.waitForFunction(() => display?.active);
  console.log(
    "source",
    await a.evaluate(() => [
      screenTrack().getSettings(),
      display.getAudioTracks()[0]?.label,
    ]),
  );
  assert(
    await a.evaluate(
      () =>
        activeProfile.name === "Orbit Run" &&
        display.getAudioTracks()[0]?.label === "GameAudio" &&
        screenTrack().getSettings().displaySurface === "window",
    ),
  );
  await b.click("#live button");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  console.log(
    "receiver",
    await b.evaluate(() => [
      document.querySelector("video").videoWidth,
      document.querySelector("video").videoHeight,
    ]),
  );
  await b.waitForFunction(async () =>
    [...(await [...peers.values()][0].pc.getStats()).values()].some(
      (x) =>
        x.type === "inbound-rtp" &&
        x.kind === "audio" &&
        x.totalAudioEnergy > 0,
    ),
  );
  assert(
    await a.evaluate(() => {
      const t = [...peers.values()][0].pc
        .getSenders()
        .find((s) => s.track?.kind === "video");
      const p = t.getParameters();
      return (
        p.degradationPreference === "maintain-framerate" &&
        p.encodings[0].maxFramerate === 15 &&
        p.encodings[0].maxBitrate === 8000000
      );
    }),
  );
  assert(await b.evaluate(() => !mic && ![...peers.values()][0].game.muted));
  await b.click("#deafen");
  assert(await b.evaluate(() => [...peers.values()][0].game.muted));
  await b.click("#deafen");
  await b.bringToFront();
  await b.click("video");
  await b.waitForFunction(() => !!document.fullscreenElement);
  await b.click("video");
  await b.waitForFunction(() => !document.fullscreenElement);
  await b.click("#options");
  await b.click(".tabs button:has-text('Screen sharing')");
  await b.click("#stats");
  await b.click("#save");
  await b.waitForSelector("figcaption", { state: "hidden" });
  await a.evaluate(() => {
    window.sharedTracks = display.getTracks();
  });
  await a.click("#share");
  await b.waitForSelector("#streams", { state: "hidden" });
  assert(
    await a.evaluate(() => sharedTracks.every((t) => t.readyState === "ended")),
  );
  console.log(
    "Window, input audio, actual sender limits, full screen, stats toggle and cleanup passed",
  );
  await picker();
  await a.click(".sources button");
  await a.click("#begin");
  await a.waitForFunction(() => display?.active);
  const s = await a.evaluate(() => screenTrack().getSettings());
  console.log("monitor", s);
  assert(
    s.displaySurface === "monitor" && s.width === 1920 && s.height === 1080,
  );
  assert(await a.evaluate(() => !display.getAudioTracks().length));
  await b.click("#live button");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth === 1920,
  );
  await a.click("#share");
  console.log("Monitor, default audio privacy and 1080p playback passed");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    for (const app of apps) {
      const p = await app.firstWindow();
      console.log((await p.innerText("body")).slice(-450));
    }
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

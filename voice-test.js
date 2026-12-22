const { _electron } = require("playwright"),
  assert = require("node:assert");
const apps = [];
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova"][i]);
  return p;
}
const fs = require("node:fs"),
  path = require("node:path");
(async () => {
  const a = await open(1),
    b = await open(2);
  const close = (p) => p.click("#close");
  const click = (p, t) => p.getByText(t, { exact: true }).first().click();
  await a.fill("#port", "47921");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = process.env.INTERNET
    ? await a.evaluate(() => api.internetInvite())
    : await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
  async function join() {
    await b.click("#join");
    await b.fill("#url", invite);
    await b.click("#start");
    await b.waitForSelector("#room");
    for (const p of [a, b])
      await p.waitForFunction(
        () => [...peers.values()][0]?.dc?.readyState === "open",
      );
  }
  await join();
  for (const p of [a, b]) {
    assert(await p.isHidden("#voice"));
    assert.equal(await p.getByText("Join voice", { exact: true }).count(), 0);
    await p.click('[data-room="Lounge"]');
    await p.waitForSelector("#voice");
    assert.equal(await p.innerText("#voice"), "Leave voice");
    await p.waitForFunction(() => !![...peers.values()][0].guard);
  }
  await b.click("#options");
  // RNNoise removes test tones.
  await b.uncheck("#denoise");
  await b.locator("#micLimit").evaluate((r) => {
    r.value = 60;
    r.oninput();
  });
  await b.click("#save");
  await b.waitForFunction(() => prefs.micLimit === 60);
  await a
    .locator(".roomMember")
    .filter({ hasText: "Nova" })
    .click({ button: "right" });
  await a.locator("#shoutLimit").evaluate((r) => {
    r.value = 25;
    r.oninput();
  });
  await close(a);
  await b.evaluate(() => {
    // Replace fake hardware with a known test signal, keeping the real outbound chain.
    const dest = context.createMediaStreamDestination(),
      osc = context.createOscillator();
    window.tone = context.createGain();
    tone.gain.value = 0.1;
    osc.frequency.value = 440;
    osc.connect(tone).connect(dest);
    osc.start();
    connectInput(dest.stream);
  });
  await a.evaluate(() => {
    const peer = [...peers.values()][0],
      meter = context.createAnalyser();
    peer.guard.connect(meter);
    const values = new Float32Array(meter.fftSize);
    window.peak = () => {
      meter.getFloatTimeDomainData(values);
      return Math.max(...values);
    };
  });
  await a.waitForFunction(() => peak() > 0.03);
  await b.click("#hideWindow");
  // Background throttling is off during calls. Check the native window.
  const visible = () =>
    apps[1].evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.getTitle() === "-Sugar-")
        .isVisible(),
    );
  await b.waitForTimeout(300);
  assert(!(await visible()));
  await b.evaluate(() => (tone.gain.value = 0.43));
  await a.waitForFunction(() => [...peers.values()][0].cutOff && peak() === 0);
  assert(await b.isHidden("#micCut"));
  await b.evaluate(() => (tone.gain.value = 0.1));
  await a.waitForFunction(() => peak() > 0.03);
  await apps[1].evaluate(({ app }) => app.emit("second-instance", {}, []));
  assert(await visible());
  console.log("Voice transmission and recovery while hidden passed");
  await b.evaluate(() => (tone.gain.value = 0.9));
  await b.waitForSelector("#micCut");
  await a.waitForFunction(() => peak() < 0.005);
  await b.evaluate(() => (tone.gain.value = 0.1));
  await b.waitForSelector("#micCut", { state: "hidden" });
  await a.waitForFunction(() => peak() > 0.03);
  await b.click("#mic");
  await a.waitForFunction(() => peak() < 0.005);
  await b.waitForTimeout(500);
  assert(await b.evaluate(() => muted && !mic.getAudioTracks()[0].enabled));
  await a.click("#voice");
  await a.waitForFunction(
    () => !mic && ![...peers.values()][0].guard && $("voice").hidden,
  );
  await a.click('[data-room="Lounge"]');
  await b.click("#mic");
  await a.waitForFunction(() => !![...peers.values()][0].guard);
  console.log(
    "Room-only join, leave, mic and receiver cutoff, recovery, manual mute and rejoin passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

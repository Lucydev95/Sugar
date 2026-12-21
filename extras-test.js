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
  await a.screenshot({ path: "sugar-home.png" });
  await a.fill("#title", "Moon Club");
  await a.fill("#port", "47840");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  await a.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  console.log("data open");
  await a.fill("#message", "Hello! 👋");
  await a.press("#message", "Enter");
  await b.waitForSelector("article", { timeout: 1150 });
  console.log("direct chat");
  await b.click('[data-room="Lounge"]');
  await a.click('[data-room="Lounge"]');
  await a.waitForFunction(() => users.every((u) => u.voice));
  await a.click("#mic");
  assert(await a.evaluate(() => muted));
  await a.click("#sounds");
  const wave = Buffer.alloc(44 + 16000);
  wave.write("RIFF", 0);
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24);
  wave.writeUInt32LE(16000, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write("data", 36);
  wave.writeUInt32LE(16000, 40);
  for (let i = 0; i < 8000; i++)
    wave.writeInt16LE(
      Math.round(18000 * Math.sin((i * Math.PI) / 10)),
      44 + 2 * i,
    );
  await a.setInputFiles("#content input[type=file]", {
    name: "tone.wav",
    mimeType: "audio/wav",
    buffer: wave,
  });
  await a.waitForSelector("#content .grid button:nth-child(7)");
  const energy = async () =>
    b.evaluate(async () =>
      [...(await [...peers.values()][0].pc.getStats()).values()]
        .filter((s) => s.type === "inbound-rtp" && s.kind === "audio")
        .reduce((v, s) => v + s.totalAudioEnergy, 0),
    );
  for (let i = 0; i < 7; i++) {
    const e = await energy();
    await a.locator(".grid button").nth(i).click();
    await b.waitForTimeout(1450);
    assert((await energy()) > e, "No sound for clip " + i);
  }
  console.log("Six built-in effects and custom WAV delivered over muted mic");
  await a.click("#close");
  await a.click("#smile");
  await a.click(".emoji button");
  await a.press("#message", "Enter");
  await b.waitForSelector("article:nth-child(2)");
  console.log("Emoji delivered");
  for (const k of ["V", "T", "B", "X"]) {
    await a.click("#options");
    await a.selectOption("#mode", "Hold");
    await a.selectOption("#key", "Key" + k);
    await a.click("#save");
    await a.waitForSelector("#modal", { state: "hidden" });
    if (await a.evaluate(() => muted)) await a.click("#mic");
    await a.click("#server");
    await a.keyboard.down(k.toLowerCase());
    assert(await a.evaluate(() => mic.getAudioTracks()[0].enabled));
    await a.keyboard.up(k.toLowerCase());
    assert(!(await a.evaluate(() => mic.getAudioTracks()[0].enabled)));
  }
  console.log("Keyboard V, T, B, X passed");
  await a.reload();
  await a.waitForFunction(() => clips.get("tone.wav") instanceof Blob);
  assert.equal(await a.evaluate(() => clips.get("tone.wav").size), wave.length);
  await a.evaluate(() => saveClip("tone.wav", null));
  await a.reload();
  assert(
    await a.evaluate(async () => {
      await library;
      return !clips.has("tone.wav");
    }),
  );
  console.log("Sound library reload and removal passed");
})()
  .catch(async (e) => {
    console.log(e);
    for (const app of apps)
      console.log(
        (await (await app.firstWindow()).innerText("body")).slice(-450),
      );
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

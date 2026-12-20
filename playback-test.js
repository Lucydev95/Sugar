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
  p.setDefaultTimeout(42000);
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
  await a.evaluate(() => document.querySelector("#share").onclick());
  await a.locator(".grid button").first().click();
  await a.click("#begin");
  await b.waitForSelector("#live button");
  assert.equal(
    await a.evaluate(() =>
      [...peers.values()][0].pc
        .getSenders()
        .some((s) => s.track?.kind === "video"),
    ),
    false,
  );
  await b.click("#live button");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await b.waitForTimeout(5000);
  console.log(
    await a.evaluate(async () => {
      if ([...peers.values()][0].native) return { encoder: hardwareStatus };
      const report = await [...peers.values()][0].pc
        .getTransceivers()
        .find((t) => t.receiver.track.kind === "video")
        .sender.getStats();
      const out = [...report.values()].find(
        (x) => x.type === "outbound-rtp" && x.kind === "video",
      );
      return {
        encoder: out.encoderImplementation,
        codec: report.get(out.codecId).mimeType,
      };
    }),
  );
  const result = await b.evaluate(async () => {
    const v = document.querySelector("video");
    const samples = [];
    let presented = 0,
      previous = 0,
      callback;
    function frame(_, metadata) {
      const current = metadata.presentedFrames;
      if (previous && current >= previous) presented += current - previous;
      previous = current;
      callback = v.requestVideoFrameCallback(frame);
    }
    callback = v.requestVideoFrameCallback(frame);
    await new Promise((resolve) => v.requestVideoFrameCallback(resolve));
    function read() {
      return {
        frames: presented,
        time: performance.now(),
        w: v.videoWidth,
        h: v.videoHeight,
      };
    }
    const start = read();
    let last = start;
    for (let i = 0; i < 15; i++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const q = read();
      samples.push([
        q.w,
        q.h,
        +(((q.frames - last.frames) * 1000) / (q.time - last.time)).toFixed(2),
      ]);
      last = q;
    }
    v.cancelVideoFrameCallback(callback);
    const average =
      ((last.frames - start.frames) * 1000) / (last.time - start.time);
    return {
      average,
      samples,
      met: samples.every(([w, h, fps]) => w >= 1920 && h >= 1080 && fps >= 60),
    };
  });
  console.log(JSON.stringify(result));
  console.log("Sender feedback", await a.innerText("#live"));
  await b.click("figure button");
  await a.waitForFunction(
    () =>
      ![...peers.values()][0].pc
        .getSenders()
        .some((s) => s.track?.kind === "video") && !job,
  );
  await b.click("#live button");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await a.click("#share");
  await b.waitForSelector("#streams", { state: "hidden" });
  console.log("Watch, stop and resume passed");
  if (!result.met) process.exitCode = 2;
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

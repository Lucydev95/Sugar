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
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova", "Guest"][i]);
  return p;
}
(async () => {
  const a = await open(1),
    b = await open(2);
  if (!process.env.DIRECT)
    for (const p of [a, b])
      await p.evaluate(() => {
        iceConfig = () => ({ iceServers: [] });
        const add = RTCPeerConnection.prototype.addIceCandidate;
        RTCPeerConnection.prototype.addIceCandidate = function (c) {
          if (c.candidate.includes("candidate:47092 "))
            return add.call(this, c);
          return Promise.resolve();
        };
      });
  await a.fill("#port", "47883");
  await a.fill("#title", "Moon Club");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = process.env.INTERNET
    ? await a.evaluate(() => api.internetInvite())
    : await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  await a.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  console.log("data open");
  for (const p of [a, b]) await p.click('[data-room="Lounge"]');
  for (const p of [a, b])
    await p.waitForFunction(async () =>
      [...(await [...peers.values()][0].pc.getStats()).values()].some(
        (x) =>
          x.type === "inbound-rtp" &&
          x.kind === "audio" &&
          x.packetsReceived > 25,
      ),
    );
  console.log("Bidirectional audio received");
  await a.bringToFront();
  await a.click("#share");
  await a.waitForTimeout(1500);
  console.log(
    "Picker",
    await a.evaluate(() => [
      $("modal").open,
      document.querySelector(".sources")?.childElementCount,
      document.querySelector(".sources + small")?.innerText,
    ]),
  );
  await a.locator(".grid button").first().click();
  await a.selectOption("#fps", "60");
  await a.selectOption("#size", "1080");
  await a.click("#begin");
  await b.click("#live button");

  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  const dotVisible = () =>
    apps[0].evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().some(
        (w) => w.isVisible() && w.webContents.getURL().endsWith("/live.html"),
      ),
    );
  for (let n = 0; n < 40 && !(await dotVisible()); n++)
    await a.waitForTimeout(100);
  assert(await dotVisible());
  if (process.env.MOTION) {
    await a.bringToFront();
    await a.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 960;
      c.height = 480;
      c.style = "position:fixed;inset:0;z-index:9999";
      document.body.append(c);
      const ctx = c.getContext("2d");
      function frame(t) {
        ctx.fillStyle = "#002841";
        ctx.fillRect(0, 0, 960, 480);
        ctx.fillStyle = "#4effed";
        ctx.fillRect((t / 2) % 960, 30, 42, 420);
        ctx.font = "40px sans-serif";
        ctx.fillText(String(Math.round(t)), 100, 240);
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    await b.waitForTimeout(2500);
    const sample = () =>
      b.evaluate(() => {
        const v = document.querySelector("video"),
          q = v.getVideoPlaybackQuality();
        return {
          time: performance.now(),
          frames: q.totalVideoFrames - q.droppedVideoFrames,
          dropped: q.droppedVideoFrames,
        };
      });
    const first = await sample();
    await b.waitForTimeout(10000);
    const last = await sample();
    console.log(
      "Presented FPS",
      (
        ((last.frames - first.frames) * 1000) /
        (last.time - first.time)
      ).toFixed(1),
      "dropped",
      last.dropped - first.dropped,
    );
  } else await b.waitForTimeout(4000);
  console.log(
    "Viewer",
    await b.evaluate(() => {
      const v = document.querySelector("video");
      return [
        v.videoWidth,
        v.videoHeight,
        v.getVideoPlaybackQuality().totalVideoFrames,
      ];
    }),
  );
  for (const p of [a, b])
    assert(
      await p.evaluate(async (direct) => {
        const peer = [...peers.values()][0],
          stats = await peer.pc.getStats();
        // The pair in use briefly leaves "succeeded" during routine checks.
        const { selectedCandidatePairId } = [...stats.values()].find(
          (x) => x.type === "transport",
        );
        const pair = stats.get(selectedCandidatePairId);
        const remote = stats.get(pair.remoteCandidateId);
        return (
          (direct ? !peer.route : remote.port === peer.route.port) &&
          pair.bytesReceived > 1000 &&
          pair.bytesSent > 1000
        );
      }, !!process.env.DIRECT),
    );
  await a.click("#share");
  for (let n = 0; n < 40 && (await dotVisible()); n++)
    await a.waitForTimeout(100);
  assert(!(await dotVisible()));
  console.log("Live indicator appeared and closed with capture");
  console.log(
    process.env.DIRECT
      ? "Direct path verified"
      : "Screen decoded via room, nominated fallback path verified",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app.close();
  });

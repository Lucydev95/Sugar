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
  await a.fill("#message", "Hello! 👋");
  await a.press("#message", "Enter");
  await b.waitForSelector("article", { timeout: 1150 });
  console.log("direct chat");
  await b.click('[data-room="Lounge"]');
  await a.click('[data-room="Lounge"]');
  await a.waitForFunction(() => users.every((u) => u.voice));
  await a.click("#sounds");
  await a.click(".grid button");
  await a.click("#close");
  await b.waitForFunction(async () =>
    [...(await [...peers.values()][0].pc.getStats()).values()].some(
      (x) =>
        x.type === "inbound-rtp" && x.kind === "audio" && x.bytesReceived > 0,
    ),
  );
  console.log("audio received");
  await b.screenshot({ path: "sugar-room.png" });
  await a.evaluate(() => document.querySelector("#share").onclick());
  await a.waitForTimeout(600);
  console.log(
    await a.evaluate(() => [
      document.querySelector("dialog").open,
      document.querySelector("#toast").textContent,
    ]),
  );
  await a.locator(".grid button").first().click();
  await a.click("#begin");
  await b.locator("#live button").first().click();
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  console.log(await a.evaluate(() => screenTrack().getSettings()));
  await b.waitForTimeout(8500);
  console.log("received", await b.innerText("figcaption"));
  await a.click("#share");
  await a.click("#exit");
  await a.click("#content button");
  await b.waitForSelector("#home");
  await a.click("#saved button:last-child");
  await a.waitForSelector("article");
  assert((await a.innerText("article")).includes("Hello!"));
  console.log("history ok");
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

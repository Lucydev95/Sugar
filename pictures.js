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
  await a.screenshot({ path: "Start.png" });
  await a.fill("#title", "After Hours");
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
  await b.click("#voice");
  await a.click("#voice");
  await a.waitForFunction(() => users.every((u) => u.voice));
  const { connect } = require("./app/room");
  const extras = {};
  for (const name of ["Juno", "Kai", "Leo", "Sage"]) {
    await new Promise((resolve) => {
      extras[name] = connect(
        invite,
        name,
        (m) => {
          if (m.type === "welcome") resolve();
        },
        () => {},
      );
    });
  }
  async function send(user, text, n) {
    if (typeof user === "string")
      extras[user].send({
        type: "chat",
        channel: "general",
        id: require("crypto").randomUUID(),
        text,
      });
    else {
      await user.fill("#message", text);
      await user.press("#message", "Enter");
    }
    await a.waitForFunction(
      (n) => document.querySelectorAll("article").length >= n,
      n,
    );
  }
  await send(a, "Anyone up for a game night? 🎮", 1);
  await send("Juno", "I’m in! Can we try the new map first?", 2);
  await send(
    b,
    "Already in voice. I’ll share my screen for the first round.",
    3,
  );
  await send("Kai", "Who added the sad trombone to the soundboard? 😂", 4);
  await send(a, "Guilty. Saving it for my next spectacular defeat.", 5);
  await send(b, "That should take about 30 seconds 👀", 6);
  await a.evaluate(() => document.activeElement.blur());
  await a.waitForTimeout(500);
  await a.screenshot({ path: "Chat.png" });
  await a.click("#sounds");
  await a.screenshot({ path: "Soundboard.png" });
  for (const c of Object.values(extras)) c.close();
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

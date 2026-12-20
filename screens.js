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
  const p = await open(1);
  await p.fill("#title", "After Hours");
  await p.fill("#port", "47828");
  await p.click("#start");
  await p.waitForSelector("#room");
  await p.click("#options");
  await p.selectOption("#input", { label: "Studio_Mic" });
  await p.selectOption("#output", { label: "Headphones" });
  await p.selectOption("#mode", "Hold");
  await p.click("#hotkey");
  await p.screenshot({ path: "Settings.png" });
  await p.click("button:has-text('Screen sharing')");
  await p.screenshot({ path: "Quality.png" });
  await p.click("#close");
  await apps[0].evaluate(async ({ BrowserWindow }, file) => {
    const game = new BrowserWindow({
      width: 840,
      height: 500,
      autoHideMenuBar: true,
      backgroundColor: "#123456",
    });
    await game.loadFile(file);
  }, process.cwd() + "/game-fixture.html");
  await p.bringToFront();
  await p.evaluate(() => $("share").onclick());
  await p.click("button:has-text('Games & windows')");
  await p.click("[title='Orbit Run']");
  await p.screenshot({ path: "Picker.png" });
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

"use strict";
// "Your data" in Settings, in the real window: chats come back with the same
// folder, and Delete everything removes it once Sugar has closed.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const data = path.join(process.cwd(), "tmp-data-" + process.pid);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let app;
async function open(...more) {
  app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + data,
      ...more,
    ],
    timeout: 30000,
  });
  // Runs before the page has loaded, so a question at the start is seen too.
  await app.evaluate(({ dialog }) => {
    globalThis.asked = [];
    globalThis.answers = [];
    dialog.showMessageBox = async (_, text) => {
      globalThis.asked.push(text);
      return { response: globalThis.answers.shift() ?? text.cancelId };
    };
  });
  const p = await app.firstWindow();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    console.error(e);
    process.exitCode = 1;
  });
  await p.waitForSelector("#setupOptions");
  return p;
}
const asked = () => app.evaluate(() => globalThis.asked.length);
const answer = (n) => app.evaluate((_, n) => globalThis.answers.push(n), n);
(async () => {
  let p = await open();
  await p.fill("#nickname", "Mira");
  await p.fill("#title", "Kept room");
  await p.fill("#port", "47957");
  await p.click("#start");
  await p.waitForSelector("#room");
  await p.fill("#message", "still here");
  await p.press("#message", "Enter");
  await p.waitForSelector("#posts article");
  await app.close();

  p = await open();
  await p.getByText("Kept room", { exact: true }).click();
  await p.waitForSelector("#room");
  await p.getByText("still here", { exact: true }).waitFor();
  await p.click("#options");
  await p.getByText("Startup & data", { exact: true }).click();
  await p.waitForFunction((d) => $("dataFolder").textContent === d, data);
  if (process.env.SHOTS)
    await p.screenshot({ path: path.join(process.env.SHOTS, "data.png") });
  await p.click("#eraseData");
  await wait(500);
  assert.equal(await asked(), 1);
  assert(fs.existsSync(path.join(data, "rooms")));
  await p.locator("#room").waitFor();
  await answer(1);
  const closed = new Promise((r) => app.process().once("exit", r));
  await p.click("#eraseData").catch(() => {});
  await closed;
  for (let n = 0; n < 60 && fs.existsSync(data); n++) await wait(250);
  assert(!fs.existsSync(data), "data left");
  console.log("Chats return, and Delete everything passed");

  // The menu entry must do nothing where Sugar was not installed as a package.
  if (process.platform === "linux" && !process.env.EXE) {
    p = await open("--uninstall");
    await wait(1000);
    assert.equal(await asked(), 0);
    assert.equal(await p.locator("#uninstall").count(), 0);
    await app.close();
  }
  fs.rmSync(data, { recursive: true, force: true });
  process.exit();
})().catch(async (e) => {
  console.error(e);
  await app?.close().catch(() => {});
  process.exit(1);
});

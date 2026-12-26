const { _electron } = require("playwright"), assert = require("node:assert/strict"), { spawnSync } = require("node:child_process");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const running = () => /-Sugar-\.exe|rally-core/.test(spawnSync("tasklist", { encoding: "utf8" }).stdout);
async function gone() { for (let i = 0; i < 80 && running(); i++) await wait(250); assert(!running(), "still running"); }
async function open(exe) {
  const app = await _electron.launch({ executablePath: exe, args: [], timeout: 60000 });
  const p = await app.firstWindow(); p.setDefaultTimeout(30000); await p.waitForSelector("#setupOptions"); await p.waitForLoadState();
  return [app, p];
}
async function chat(p, text) {
  await p.fill("#nickname", "Nova"); await p.fill("#title", "Kept room"); await p.fill("#port", "47931"); await p.click("#start");
  await p.waitForSelector("#room"); await p.fill("#message", text); await p.press("#message", "Enter"); await p.waitForSelector("#posts article");
}
async function back(p, text) {
  await p.getByText("Kept room", { exact: true }).click(); await p.waitForSelector("#room"); await p.getByText(text, { exact: true }).waitFor();
}
module.exports = { wait, running, gone, open, chat, back };

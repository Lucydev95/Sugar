// Temporary: the real uninstaller with the real app and its normal profile.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { spawn, spawnSync } = require("node:child_process");
const { wait, gone, open, chat, back } = require("./win-lib");
const dir = path.join(process.env.LOCALAPPDATA, "Programs", "-Sugar-"), exe = path.join(dir, "-Sugar-.exe"), un = path.join(dir, "Uninstall.exe");
const data = path.join(process.env.APPDATA, "-Sugar-"), old = path.join(process.env.APPDATA, "Rally");
const setup = () => { assert.equal(spawnSync("out\\Sugar-1.2.0-Setup-x64.exe", ["/S"]).status, 0); assert(fs.existsSync(exe)); };
const click = (text, button, shot = "") => {
  const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "ci\\click.ps1", text, button, shot], { encoding: "utf8" });
  console.log("  [" + button + "] " + r.stdout.trim().replace(/\s+/g, " ").slice(0, 2500)); assert.equal(r.status, 0); return r.stdout; };
const removed = async () => { for (let i = 0; i < 80 && fs.existsSync(un); i++) await wait(250); assert(!fs.existsSync(exe), "still installed"); };
const closeAll = () => spawnSync("powershell", ["-NoProfile", "-Command", "Get-Process | Where-Object { $_.Name -like 'Un_*' -or $_.Name -like 'Au_*' -or $_.Name -eq 'Uninstall' } | Stop-Process -Force"]);
const start = () => spawn(un, [], { detached: true, stdio: "ignore" }).unref();
(async () => {
  setup(); let [app, p] = await open(exe); assert.equal(await app.evaluate(({ app }) => app.getPath("userData")), data);
  await chat(p, "kept chat"); await app.close(); await gone();
  spawnSync(un, ["/S"]); await removed(); assert(fs.existsSync(path.join(data, "rooms"))); console.log("OK a silent removal keeps the chats");
  setup(); [app, p] = await open(exe); await back(p, "kept chat"); console.log("OK they are back after installing again");
  // Sugar is open.
  start(); click("Uninstall", "Uninstall"); click("still open", "Cancel"); closeAll(); await wait(1000);
  assert(fs.existsSync(exe)); await app.close(); await gone(); console.log("OK an open Sugar stops the removal");
  start(); click("Uninstall", "Uninstall"); click("keep your chats", "Cancel", "keep"); closeAll(); await wait(1000); assert(fs.existsSync(exe) && fs.existsSync(data));
  start(); click("Uninstall", "Uninstall"); click("keep your chats", "No"); assert.match(click("Delete everything", "No", "delete"), /default: No/); closeAll(); await wait(1000);
  assert(fs.existsSync(exe) && fs.existsSync(path.join(data, "rooms"))); console.log("OK cancelling changes nothing");
  start(); click("Uninstall", "Uninstall"); assert.match(click("keep your chats", "Yes"), /default: Yes/); await removed(); await wait(1000); closeAll(); await wait(1500); assert(fs.existsSync(path.join(data, "rooms")));
  setup(); [app, p] = await open(exe); await back(p, "kept chat"); await app.close(); await gone(); console.log("OK Yes keeps the chats, and they are back");
  fs.mkdirSync(path.join(old, "rooms"), { recursive: true }); fs.writeFileSync(path.join(old, "rooms", "x"), "x");
  start(); click("Uninstall", "Uninstall"); click("keep your chats", "No"); click("Delete everything", "Yes"); await removed();
  for (let i = 0; i < 60 && (fs.existsSync(data) || fs.existsSync(old)); i++) await wait(250);
  assert(!fs.existsSync(data) && !fs.existsSync(old)); closeAll(); console.log("OK No, then Yes deletes everything");
  // Delete everything in Settings.
  setup(); [app, p] = await open(exe); await chat(p, "short lived"); await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); });
  await p.click("#options"); await p.getByText("Startup & data", { exact: true }).click(); await p.click("#eraseData").catch(() => {});
  await gone(); for (let i = 0; i < 60 && fs.existsSync(data); i++) await wait(250); assert(!fs.existsSync(data)); console.log("OK Delete everything in Settings");
  console.log("SETUP PASSED"); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

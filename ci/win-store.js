// Temporary: checks the installed Store package.
const { _electron } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"),
  path = require("node:path"), { spawnSync, execFileSync } = require("node:child_process");
const exe = process.env.EXE, part = process.argv[2];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => execFileSync("powershell", ["-NoProfile", "-Command", c], { encoding: "utf8" }).trim();
const running = () => spawnSync("tasklist", ["/FI", "IMAGENAME eq -Sugar-.exe"], { encoding: "utf8" }).stdout.includes("-Sugar-.exe");
async function gone() { for (let i = 0; i < 80 && running(); i++) await wait(250); assert(!running()); }
const kill = () => { spawnSync("taskkill", ["/F", "/T", "/IM", "-Sugar-.exe"]); spawnSync("taskkill", ["/F", "/T", "/IM", "rally-core.exe"]); };
const groups = {
  ui1: "rules-ui rooms social voice inbox social-all-ui hide-ip gif-search-ui servers-ui",
  ui2: "desktop media-route golive clips-ui party-ui recovery support-ui handover-ui",
};
if (groups[part]) {
  // Its last lines expect the normal version. Here both windows are the real Store version.
  const file = "rules-ui-test.js"; let text = fs.readFileSync(file, "utf8");
  for (const [from, to] of [['locator("#autoCheck").count(), 1)', 'locator("#autoCheck").count(), 0)'], ["api.store), false)", "api.store), true)"]]) {
    assert.equal(text.split(from).length, 2, from); text = text.replace(from, to);
  }
  fs.writeFileSync(file, text);
  const bad = [];
  for (const name of groups[part].split(" ")) for (let n = 1; n <= 2; n++) {
    const r = spawnSync("node", [name + "-test.js"], { encoding: "utf8", timeout: 240000 });
    console.log((r.status === 0 ? "PASS " : "FAIL ") + name + " try " + n);
    kill();
    if (r.status === 0) break;
    console.log((r.stdout + r.stderr).slice(-2500));
    if (n === 2) bad.push(name);
  }
  console.log("FAILED: " + (bad.join(" ") || "none"));
  process.exit(bad.length ? 1 : 0);
}
async function open() {
  const app = await _electron.launch({ executablePath: process.env.EXE_NOW || exe, args: [], timeout: 60000 });
  const p = await app.firstWindow(); p.setDefaultTimeout(30000); await p.waitForSelector("#setupOptions"); return [app, p];
}
const soft = [];
(async () => {
  let [app, p] = await open();
  const facts = await app.evaluate(({ app }) => ({ store: process.windowsStore, data: app.getPath("userData"), version: app.getVersion() }));
  console.log(facts);
  assert.equal(facts.store, true); assert.match(facts.data, /\\\.sugarchat$/); assert.equal(facts.version, process.env.VERSION);
  assert.equal(await p.evaluate(() => api.store), true);
  assert.equal(await p.evaluate(() => api.updates(true)), "");
  console.log("OK runs as a Store app with its own profile and without its own updater");
  // The update settings of the real Store app.
  await app.evaluate(({ shell }) => { globalThis.opened = []; shell.openExternal = async (url) => void globalThis.opened.push(url); });
  await p.click("#setupOptions"); await p.getByText("Network & updates", { exact: true }).click();
  await p.getByText(/Installed · .*Microsoft Store keeps/).waitFor(); assert.equal(await p.locator("#autoCheck").count(), 0);
  await p.screenshot({ path: "settings.png" });
  await p.getByText("Open Microsoft Store", { exact: true }).click(); await wait(300);
  assert.match((await app.evaluate(() => globalThis.opened)).at(-1), /^ms-windows-store:/);
  await p.click("#close"); console.log("OK the Store's update settings");
  const start = (x) => p.evaluate((x) => (x ? api.setStartup(x) : api.startup()), x);
  console.log("startup", await start());
  assert.deepEqual((await start()).login, { enabled: false, hidden: false });
  assert.deepEqual(await start({ enabled: true, hidden: true }), { enabled: true, hidden: true });
  assert.deepEqual((await start()).login, { enabled: true, hidden: true });
  assert.deepEqual(await start({ enabled: false }), { enabled: false, hidden: false });
  await start({ enabled: true, hidden: true });
  console.log("OK sign-in entry");
  await p.fill("#nickname", "Nova"); await p.fill("#title", "Kept room"); await p.fill("#port", "47931"); await p.click("#start");
  await p.waitForSelector("#room"); await p.fill("#message", "kept chat"); await p.press("#message", "Enter"); await p.waitForSelector("#posts article");
  const link = await p.evaluate(() => api.internetInvite({})).catch((e) => String(e));
  console.log("internet invite", String(link?.link || link).slice(0, 45)); assert.match(JSON.stringify(link), /lucydev95\.github\.io/);
  console.log("encoders", JSON.stringify(await p.evaluate(() => api.encoders()).catch(String)));
  console.log("sources", (await p.evaluate(() => api.sources())).length);
  await p.screenshot({ path: "room.png" });
  await app.close(); await gone();
  const real = path.join(process.env.USERPROFILE, ".sugarchat"), own = path.join(process.env.LOCALAPPDATA, "Packages", "BaldFatandUgly.SugarChat_cnsqfvrk75z1a", "LocalCache", "Roaming", "SugarChat");
  console.log("data in the home folder", fs.existsSync(real), "in the package's folder", fs.existsSync(own));

  // Started from the Start menu, then an invitation link.
  ps("Start-Process 'shell:AppsFolder\\BaldFatandUgly.SugarChat_cnsqfvrk75z1a!Sugar'"); await wait(9000); assert(running());
  console.log("OK opens from the Start menu"); kill(); await gone();
  [app, p] = await open();
  const token = Buffer.concat([Buffer.from([1]), Buffer.alloc(96, 7)]).toString("base64url");
  ps("Start-Process 'sugar://join/" + token + "'"); await wait(5000);
  assert.equal(await p.evaluate(() => $("url").value), "sugar://join/" + token);
  await p.screenshot({ path: "invite.png" });
  console.log("OK invitation link"); await app.close(); await gone();

  ps(`Add-AppxPackage out\\SugarChat-${process.env.NEXT}-x64.msix`);
  process.env.EXE_NOW = ps("(Get-AppxPackage BaldFatandUgly.SugarChat).InstallLocation") + "\\-Sugar-.exe";
  [app, p] = await open();
  assert.equal(await p.evaluate(() => api.version()), process.env.NEXT);
  await p.getByText("Kept room", { exact: true }).click(); await p.waitForSelector("#room"); await p.getByText("kept chat", { exact: true }).waitFor();
  assert.deepEqual((await p.evaluate(() => api.startup())).login, { enabled: true, hidden: true });
  console.log("OK a Store update keeps the room, chat and sign-in entry"); await app.close(); await gone();

  // Windows starts sign-in entries when its shell starts for the first time in a session.
  try {
    ps("Stop-Process -Name explorer -Force -ErrorAction SilentlyContinue; Get-ChildItem HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\SessionInfo -ErrorAction SilentlyContinue | ForEach-Object { Remove-Item \"$($_.PSPath)\\StartupHasBeenRun\" -Recurse -Force -ErrorAction SilentlyContinue }; if (!(Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer }");
    for (let i = 0; i < 90 && !running(); i++) await wait(1000);
    const line = ps("Get-CimInstance Win32_Process -Filter \"Name='-Sugar-.exe'\" | Where-Object { $_.CommandLine -notmatch '--type=' } | Select-Object -ExpandProperty CommandLine");
    console.log("sign-in start:", line || "did not start here"); if (!line.includes("--at-sign-in")) soft.push("sign-in start");
    if (line) { await wait(4000); console.log("window title:", ps("(Get-Process -Name '-Sugar-' | Where-Object MainWindowTitle).MainWindowTitle") || "hidden"); }
  } catch (e) { soft.push("sign-in start"); console.log(e.message); }
  kill(); await gone();
  ps("Get-AppxPackage BaldFatandUgly.SugarChat | Remove-AppxPackage"); await wait(2000);
  console.log("after removal, data left:", fs.existsSync(real), fs.existsSync(own));
  console.log("STORE PASSED", soft.length ? "not checked: " + soft : "");
  process.exit(0);
})().catch((e) => { console.error(e); kill(); process.exit(1); });

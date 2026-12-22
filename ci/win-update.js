// Temporary: real in-app updates on Windows with the real profile folder. Only GitHub's answer is replaced.
const { _electron } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"),
  crypto = require("node:crypto"), path = require("node:path"), { spawnSync, spawn, execFileSync } = require("node:child_process");
const dir = path.join(process.env.LOCALAPPDATA, "Programs", "-Sugar-"), exe = path.join(dir, "-Sugar-.exe"),
  profile = path.join(process.env.APPDATA, "-Sugar-"), work = path.join(dir, "sugar-update");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const version = () => JSON.parse(fs.readFileSync(path.join(dir, "resources/app/package.json"))).version;
const state = () => { try { return JSON.parse(fs.readFileSync(path.join(profile, "update-state.json"))); } catch { return null; } };
const running = (name) => spawnSync("tasklist", ["/FI", "IMAGENAME eq " + name], { encoding: "utf8" }).stdout.includes(name);
async function until(fn, what, s = 90) { for (let i = 0; i < s * 4; i++) { try { if (fn()) return; } catch {} await wait(250); } throw Error("Timeout: " + what); }
async function open() {
  const app = await _electron.launch({ executablePath: exe, args: [], timeout: 60000 });
  const p = await app.firstWindow(); await p.waitForSelector("#setupOptions"); return [app, p];
}
async function update(from, to) {
  assert.equal(version(), from);
  const name = "Sugar-" + to + "-Setup-x64.exe", file = path.resolve("out", name), body = fs.readFileSync(file);
  const [app, p] = await open();
  await wait(3000);
  await app.evaluate(({}, a) => {
    global.fetch = async (url) => String(url).includes("api.github.com")
      ? Response.json({ tag_name: "v" + a.v, assets: [{ name: a.name, size: a.size, digest: "sha256:" + a.hash }] })
      : new Response(process.getBuiltinModule("fs").readFileSync(a.file));
  }, { v: to, name, size: body.length, file, hash: crypto.createHash("sha256").update(body).digest("hex") });
  assert.equal(await p.evaluate(() => api.updates(true)), to);
  // 0.9.1 finds the published 1.0.0 at startup by itself. While it downloads that, it refuses another.
  let staged = false;
  for (let i = 0; i < 60 && !staged; i++) {
    staged = await p.evaluate(async (v) => (await api.updates(true)) === v && (await api.stageUpdate(v)), to);
    if (!staged) await wait(2000);
  }
  assert.equal(staged, true);
  const t = Date.now();
  await p.evaluate(() => api.windowAction("quit")).catch(() => {});
  await until(() => running(name), "setup starts", 20).catch((e) => { if (version() !== to) throw e; });
  await until(() => !running(name), "setup ends", 180);
  console.log(from + " to " + to + " took " + ((Date.now() - t) / 1000).toFixed(0) + " s");
}
function names(want) {
  const got = execFileSync("powershell", ["-NoProfile", "-Command", "(Get-Item -LiteralPath '" + exe + "').VersionInfo.FileDescription"], { encoding: "utf8" }).trim();
  console.log("program name: " + got); assert.equal(got, want);
  assert(!fs.existsSync(path.join(process.env.APPDATA, "SugarChat"))); assert(!fs.existsSync(path.join(process.env.LOCALAPPDATA, "SugarChat")));
}
(async () => {
  // Leave something in the profile to find again.
  let [app, p] = await open();
  await p.fill("#nickname", "Nova"); await p.fill("#title", "Kept room"); await p.fill("#port", "47931"); await p.click("#start");
  await p.waitForSelector("#room"); await p.fill("#message", "kept chat"); await p.press("#message", "Enter"); await p.waitForSelector("#posts article");
  await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
  fs.writeFileSync(path.join(dir, "mine.txt"), "mine");

  if (process.argv[2] === "direct") {
    await update("0.9.1", "1.0.1");
    [app, p] = await open();
    await p.getByText("Kept room", { exact: true }).click(); await p.waitForSelector("#room");
    await p.getByText("kept chat", { exact: true }).waitFor(); await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
    names("SugarChat"); console.log("OK 0.9.1 straight to 1.0.1 keeps the room and chat\nUPDATES PASSED"); process.exit(0);
  }
  await update("0.9.1", "1.0.0");
  assert.equal(version(), "1.0.0"); assert(!fs.existsSync(work)); assert(fs.existsSync(path.join(dir, "Uninstall.exe")));
  [app, p] = await open();
  await p.getByText("Kept room", { exact: true }).click(); await p.waitForSelector("#room");
  await p.getByText("kept chat", { exact: true }).waitFor(); assert.equal(await p.evaluate(() => $("nickname").value), "Nova");
  await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
  console.log("OK 0.9.1 to 1.0.0 keeps the room, chat and name");

  names("Electron");
  await update("1.0.0", "1.0.1");
  names("SugarChat");
  assert.equal(version(), "1.0.1"); assert(!fs.existsSync(work)); assert.equal(fs.readFileSync(path.join(dir, "mine.txt"), "utf8"), "mine");
  assert.equal(state().update.to.v, "1.0.1");
  [app, p] = await open(); await wait(11000);
  assert.equal(state().update, null); assert.equal(state().current.v, "1.0.1");
  await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
  console.log("OK 1.0.0 to 1.0.1 installed and confirmed");

  await update("1.0.1", "1.0.2");
  assert.equal(version(), "1.0.1"); assert.equal(fs.readFileSync(path.join(work, "failed.txt"), "utf8"), "1.0.2 self-test");
  [app, p] = await open(); await wait(3000);
  assert.deepEqual(state().bad, ["1.0.2"]);
  console.log("OK broken 1.0.2 refused:", await p.textContent("#toast"));
  await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);

  // A program that is open keeps its version.
  [app, p] = await open();
  let r = spawnSync(path.resolve("out/Sugar-1.0.0-Setup-x64.exe"), ["/S"], { timeout: 180000 });
  assert.notEqual(r.status, 0); assert.equal(version(), "1.0.1"); assert(await p.isVisible("#setupOptions"));
  await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
  console.log("OK setup leaves an open Sugar alone");

  r = spawnSync(path.resolve("out/Sugar-1.0.3-Setup-x64.exe"), ["/S"], { timeout: 180000 });
  assert(fs.existsSync(path.join(work, "journal"))); assert.equal(version(), "1.0.3");
  const once = execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\RunOnce"], { encoding: "utf8" });
  assert.match(once, /SugarRepair.*repair\.exe/);
  spawn(exe, [], { detached: true, stdio: "ignore" }).unref();
  await until(() => version() === "1.0.1" && !fs.existsSync(path.join(work, "journal")), "repair");
  await until(() => running("-Sugar-.exe"), "reopened", 30);
  spawnSync("taskkill", ["/F", "/T", "/IM", "-Sugar-.exe"]); await wait(1500);
  [app] = await open(); await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
  console.log("OK an interrupted exchange was repaired by starting Sugar");

  r = spawnSync(path.resolve("out/Sugar-1.0.0-Setup-x64.exe"), ["/S"], { timeout: 180000 });
  assert.equal(r.status, 0); assert.equal(version(), "1.0.0");
  [app, p] = await open(); await p.getByText("Kept room", { exact: true }).waitFor(); await app.close(); await until(() => !running("-Sugar-.exe"), "closed", 20);
  console.log("OK going back to 1.0.0 by hand");
  execFileSync(path.join(dir, "Uninstall.exe"), ["/S"]); await until(() => !fs.existsSync(exe), "removal", 60); await wait(1500);
  assert.deepEqual(fs.readdirSync(dir), ["mine.txt"]);
  assert(fs.existsSync(path.join(profile, "rooms")));
  console.log("OK removal keeps the profile and unknown files\nUPDATES PASSED");
  process.exit(0);
})().catch((e) => {
  console.error(e); try { console.log("version", version(), "state", JSON.stringify(state()), "work", fs.existsSync(work) && fs.readdirSync(work), fs.existsSync(path.join(work, "failed.txt")) && fs.readFileSync(path.join(work, "failed.txt"), "utf8")); } catch {}
  process.exit(1);
});

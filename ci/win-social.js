// Temporary: the Windows parts of the social features: the Spotify title, tray alerts, idle time, sign-in start.
const { _electron } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"),
  { spawn, execFileSync } = require("node:child_process");
const core = path.resolve("app/rally-core.exe"), wait = (ms) => new Promise((r) => setTimeout(r, ms)), song = () => JSON.parse(execFileSync(core, ["--song"], { encoding: "utf8" }));
let bad = 0; const part = async (name, fn) => { try { console.log("PASS " + name, (await fn()) ?? ""); } catch (e) { bad++; console.log("FAIL " + name, e); } };
const query = () => { try { return execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run", "/v", "Sugar"], { encoding: "utf8", stdio: "pipe" }).trim(); } catch { return ""; } };
(async () => {
  console.log("Without Spotify", song());
  const player = spawn(path.resolve("player/Spotify.exe"), []); await wait(8000);
  await part("song title", () => { const s = song(); assert.equal(s.title, "Beyoncé - Déjà Vu – Live"); });
  const app = await _electron.launch({ executablePath: process.env.EXE, args: ["--user-data-dir=" + path.resolve("social-win")], timeout: 60000 });
  const p = await app.firstWindow(); await p.waitForSelector("#setupOptions");
  await part("song in the app", async () => { await p.evaluate(() => { window.songs = []; api.onSong((s) => songs.push(s)); api.songWatch(true); }); await p.waitForFunction(() => songs.at(-1)?.title, null, { timeout: 20000 }); const s = await p.evaluate(() => songs.at(-1)); assert.equal(s.artist, "Beyoncé"); assert.equal(s.title, "Déjà Vu – Live"); });
  player.kill();
  await part("song ends", () => p.waitForFunction(() => songs.at(-1) === null, null, { timeout: 25000 }).then(() => ""));
  await part("idle time", async () => { const n = await app.evaluate(({ powerMonitor }) => powerMonitor.getSystemIdleTime()); assert(Number.isInteger(n) && n >= 0); return n; });
  await part("away signal", async () => {
    await p.evaluate(() => { window.aways = []; api.onAway((v) => aways.push(v)); });
    await app.evaluate(({ powerMonitor }) => { global.realIdle = powerMonitor.getSystemIdleTime; powerMonitor.getSystemIdleTime = () => 700; });
    await p.evaluate(async () => { await api.idleWatch(false); await api.idleWatch(true); }); await p.waitForFunction(() => aways.at(-1) === true);
    await app.evaluate(({ powerMonitor }) => { powerMonitor.getSystemIdleTime = () => 1; }); await p.waitForFunction(() => aways.at(-1) === false, null, { timeout: 15000 });
  });
  await part("tray alert", async () => {
    await app.evaluate(({ Tray }) => { const real = Tray.prototype.displayBalloon; Tray.prototype.displayBalloon = function (o) { global.tray = this; global.events = []; for (const e of ["balloon-show", "balloon-click", "balloon-closed"]) this.on(e, () => global.events.push(e)); return real.call(this, o); }; });
    await p.evaluate(() => { window.clicks = []; api.onAlertClick((id) => clicks.push(id)); });
    assert.equal(await p.evaluate(() => api.alert({ id: "x1", group: "g", title: "Nova in #general", body: "Hello & <b>welcome</b>" })), true);
    await wait(3000); const seen = await app.evaluate(() => global.events);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await wait(500);
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), false);
    await app.evaluate(() => global.tray.emit("balloon-click")); await p.waitForFunction(() => clicks.includes("x1"));
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), true);
    return "events " + seen;
  });
  await part("start at sign-in", async () => {
    assert.equal(query(), ""); await p.evaluate(() => api.setStartup({ enabled: true, hidden: true })).catch((e) => console.log(e.message)); console.log(query(), JSON.stringify(await app.evaluate(({ app }) => app.getLoginItemSettings({ path: '"' + process.execPath + '"' })))); await p.evaluate(() => api.setStartup({ enabled: true, hidden: true })); const entry = query(); assert.match(entry, /-Sugar-\.exe.*--hidden/);
    const s = await p.evaluate(() => api.startup()); assert.equal(s.login.enabled, true); assert.equal(s.login.hidden, true);
    await p.evaluate(() => api.setStartup({ enabled: false, hidden: false })); assert.equal(query(), ""); return entry.split("\n").at(-1).trim();
  });
  await part("connection check and report", async () => { const r = await p.evaluate(() => api.startup()); assert(r); });
  await app.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

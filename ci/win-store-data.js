// Temporary: the Store package keeps its data through an update from 1.3.0, removal and a new installation.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
const { wait, gone, open, chat, back } = require("./win-lib");
const ps = (c) => execFileSync("powershell", ["-NoProfile", "-Command", c], { encoding: "utf8" }).trim();
const add = (v) => ps(`Add-AppxPackage out\\SugarChat-${v}-x64.msix`), exe = () => ps("(Get-AppxPackage BaldFatandUgly.SugarChat).InstallLocation") + "\\-Sugar-.exe";
const remove = async () => { ps("Get-AppxPackage BaldFatandUgly.SugarChat | Remove-AppxPackage"); await wait(2000); };
const data = path.join(process.env.USERPROFILE, ".sugarchat");
const own = path.join(process.env.LOCALAPPDATA, "Packages", "BaldFatandUgly.SugarChat_cnsqfvrk75z1a", "LocalCache", "Roaming", "SugarChat"), seen = path.join(process.env.APPDATA, "SugarChat");
const where = () => ({ home: fs.existsSync(data), own: fs.existsSync(own), appdata: fs.existsSync(seen) });
const FROM = process.env.FROM, early = FROM === "1.1.0"; // 1.1.0 kept its data inside the package
const secret = "safe words";
(async () => {
  add(FROM); let [app, p] = await open(exe()); await chat(p, "from " + FROM);
  const sealed = await app.evaluate(({ safeStorage }, s) => safeStorage.encryptString(s).toString("base64"), secret);
  await p.evaluate(() => (localStorage.keptMark = "yes")); await app.close(); await gone(); console.log(FROM, where()); assert.equal(where().home, !early);
  const check = async (v, text) => {
    [app, p] = await open(exe()); const f = await app.evaluate(({ app }) => [app.getVersion(), app.getPath("userData"), process.windowsStore]); console.log(f);
    assert.deepEqual(f, [v, data, true]); await back(p, text); assert.equal(await p.evaluate(() => localStorage.keptMark), "yes");
    assert.equal(await app.evaluate(({ safeStorage }, s) => safeStorage.decryptString(Buffer.from(s, "base64")), sealed), secret);
  };
  add("1.3.1"); await check("1.3.1", "from " + FROM); await app.close(); await gone(); console.log("1.3.1", where());
  assert.deepEqual(where(), { home: true, own: false, appdata: false }); console.log("OK the update keeps the data of " + FROM);
  await remove(); assert(where().home); add("1.3.1"); await check("1.3.1", "from " + FROM); console.log("OK chats, settings and passwords are back after removal and a new installation");
  await p.click("#options"); await p.getByText("Startup & data", { exact: true }).click(); await wait(800); await p.screenshot({ path: "store-data.png" }); console.log(await p.textContent("#dataText"));
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1 }); }); await p.click("#eraseData").catch(() => {});
  await gone(); for (let i = 0; i < 80 && where().home; i++) await wait(250); console.log("erased", where()); assert(!where().home);
  console.log("OK Delete everything"); await remove(); assert.deepEqual(where(), { home: false, own: false, appdata: false }); console.log("STORE PASSED"); process.exit(0);
})().catch((e) => { console.error(e, where()); process.exit(1); });

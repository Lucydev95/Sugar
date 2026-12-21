// Temporary: a real in-app package install. Only the GitHub answer is replaced, by a local 0.9.2 package.
const { _electron } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"),
  crypto = require("node:crypto"), path = require("node:path"), { execSync } = require("node:child_process");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const version = () => JSON.parse(fs.readFileSync("/opt/sugar-chat/resources/app/package.json")).version;
(async () => {
  const file = path.resolve(process.env.PKG), body = fs.readFileSync(file);
  assert.equal(version(), "0.9.1");
  const app = await _electron.launch({ executablePath: "/opt/sugar-chat/electron", args: [], chromiumSandbox: true });
  const p = await app.firstWindow();
  await p.waitForSelector("#setupOptions");
  await p.waitForFunction(() => !checkingUpdate, null, { timeout: 30000 });
  await p.evaluate(() => { prefs.autoCheck = prefs.autoDownload = prefs.autoInstall = false; });
  await app.evaluate(({}, a) => {
    global.fetch = async (url) => url.endsWith("/releases/latest")
      ? Response.json({ tag_name: "v0.9.2", assets: [{ name: a.name, size: a.size, digest: "sha256:" + a.hash }] })
      : new Response(process.getBuiltinModule("fs").readFileSync(a.file));
  }, { name: path.basename(file), size: body.length, file, hash: crypto.createHash("sha256").update(body).digest("hex") });
  console.log("Format", await p.evaluate(() => api.installerFormat()));
  await p.click("#setupOptions");
  await p.getByText("Network & updates", { exact: true }).click();
  await p.getByText("Check for updates", { exact: true }).click();
  await p.getByText("Install and restart", { exact: true }).click({ timeout: 30000 });
  await p.waitForFunction(() => /denied|cancelled/.test($("update").textContent), null, { timeout: 90000 });
  console.log("Without approval:", await p.textContent("#update"));
  assert.equal(version(), "0.9.1");
  assert(await p.isVisible("#setupOptions"));
  execSync("sudo sh -c 'mkdir -p /etc/polkit-1/rules.d; cat > /etc/polkit-1/rules.d/00-test.rules; chmod a+r /etc/polkit-1/rules.d/00-test.rules'",
    { input: 'polkit.addRule(function(a,s){if(a.id=="org.freedesktop.policykit.exec")return polkit.Result.YES;});\n' });
  await wait(3000);
  const old = app.process().pid, closed = new Promise((r) => app.once("close", r));
  await p.getByText("Install and restart", { exact: true }).click();
  const timer = setTimeout(async () => { console.log("Stuck:", await p.textContent("#update").catch(String)); process.exit(1); }, 240000);
  await closed; clearTimeout(timer);
  assert.equal(version(), "0.9.2");
  let pids = "";
  for (let i = 0; i < 60 && !pids; i++) {
    await wait(500);
    try { pids = execSync("pgrep -u $(id -u) -fx '/opt/sugar-chat/electron ?'").toString().trim(); } catch {}
  }
  await wait(4000);
  console.log(execSync("ps -eo pid,user,args | grep '[s]ugar-chat/electron'").toString());
  assert(pids && !pids.split("\n").includes(String(old)), "Not relaunched");
  const windows = execSync("xwininfo -root -tree").toString();
  assert(/-Sugar-/.test(windows), "No window after relaunch");
  console.log("Approved install replaced 0.9.1 with 0.9.2 and relaunched Sugar with a window");
  execSync("pkill -u $(id -u) -f /opt/sugar-chat/electron || true");
})().catch((e) => { console.error(e); process.exit(1); });

// Temporary: a real in-app package install. Only the GitHub answer is replaced, by a local 1.0.1 package.
const { _electron } = require("playwright"), assert = require("node:assert/strict"), fs = require("node:fs"),
  crypto = require("node:crypto"), path = require("node:path");
const version = () => JSON.parse(fs.readFileSync("/opt/sugar-chat/resources/app/package.json")).version;
(async () => {
  const file = path.resolve(process.env.PKG), body = fs.readFileSync(file);
  assert.equal(version(), "1.0.0");
  const app = await _electron.launch({ executablePath: "/opt/sugar-chat/electron", args: [], chromiumSandbox: true });
  const p = await app.firstWindow();
  await p.waitForSelector("#setupOptions");
  await p.waitForFunction(() => !checkingUpdate, null, { timeout: 30000 });
  await p.evaluate(() => { prefs.autoCheck = prefs.autoDownload = prefs.autoInstall = false; });
  await app.evaluate(({}, a) => {
    global.fetch = async (url) => url.endsWith("/releases/latest")
      ? Response.json({ tag_name: "v1.0.1", assets: [{ name: a.name, size: a.size, digest: "sha256:" + a.hash }] })
      : new Response(process.getBuiltinModule("fs").readFileSync(a.file));
  }, { name: path.basename(file), size: body.length, file, hash: crypto.createHash("sha256").update(body).digest("hex") });
  console.log("Format", await p.evaluate(() => api.installerFormat()));
  await p.click("#setupOptions");
  await p.getByText("Network & updates", { exact: true }).click();
  await p.getByText("Check for updates", { exact: true }).click();
  await p.getByText("Install and restart", { exact: true }).click({ timeout: 30000 });
  await p.waitForFunction(() => /denied|cancelled/.test($("update").textContent), null, { timeout: 90000 });
  console.log("Without approval:", await p.textContent("#update"));
  assert.equal(version(), "1.0.0");
  assert(await p.isVisible("#setupOptions"));
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });

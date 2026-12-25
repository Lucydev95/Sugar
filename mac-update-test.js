"use strict";
// Real updates on a Mac, with GitHub's answer replaced.
// Usage: node mac-update-test.js <folder with the disk images>
// It needs three versions: this one, the next patch, and one after that which
// does not start. mac/test-versions.sh makes them.
const { _electron } = require("playwright"),
  { execFileSync } = require("node:child_process"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
if (process.platform !== "darwin") {
  console.log("Skipped: only for a Mac");
  process.exit(0);
}
const images = path.resolve(process.argv[2]),
  chip = process.arch === "arm64" ? "arm64" : "x64",
  image = (v) => path.join(images, `Sugar-${v}-mac-${chip}.dmg`);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-mac-update-"));
// An apostrophe and a space must not confuse the script.
const folder = path.join(root, "Mira's apps"),
  app = path.join(folder, "SugarChat.app"),
  exe = path.join(app, "Contents/MacOS/SugarChat"),
  profile = path.join(root, "profile");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: "utf8" });
const version = () =>
  JSON.parse(
    fs.readFileSync(path.join(app, "Contents/Resources/app/package.json")),
  ).version;
const state = () =>
  JSON.parse(fs.readFileSync(path.join(profile, "update-state.json")));
const updating = () =>
  fs.readdirSync(folder).length > 1 ||
  run("ps", "-axo", "command=").includes("sugar-update ");
async function open() {
  const sugar = await _electron.launch({
    executablePath: exe,
    args: ["--user-data-dir=" + profile],
    timeout: 60000,
  });
  const p = await sugar.firstWindow();
  p.setDefaultTimeout(30000);
  await p.waitForSelector("#setupOptions");
  return [sugar, p];
}
async function update(to) {
  const [sugar, p] = await open();
  await wait(2000);
  const body = fs.readFileSync(image(to));
  await sugar.evaluate(
    (_, a) => {
      global.fetch = async (url) =>
        String(url).includes("api.github.com")
          ? Response.json({
              tag_name: "v" + a.v,
              assets: [
                { name: a.name, size: a.size, digest: "sha256:" + a.hash },
              ],
            })
          : new Response(process.getBuiltinModule("fs").readFileSync(a.file));
    },
    {
      v: to,
      name: path.basename(image(to)),
      size: body.length,
      file: image(to),
      hash: crypto.createHash("sha256").update(body).digest("hex"),
    },
  );
  assert.equal(await p.evaluate(() => api.updates(true)), to);
  assert.equal(await p.evaluate((v) => api.stageUpdate(v), to), true);
  const start = Date.now();
  // The script starts while Sugar closes, which can take a while.
  const closed = new Promise((r) => sugar.process().once("exit", r));
  await p.evaluate(() => api.windowAction("quit")).catch(() => {});
  const late = wait(60000).then(() => Promise.reject(Error("Still open")));
  await Promise.race([closed, late]);
  await wait(1500);
  while (updating()) {
    assert(Date.now() - start < 180000, "The update did not end");
    await wait(300);
  }
  return Math.round((Date.now() - start) / 1000) + " s";
}
(async () => {
  const [now, next, broken] = fs
    .readdirSync(images)
    .map((name) => new RegExp(`^Sugar-(.+)-mac-${chip}\\.dmg$`).exec(name)?.[1])
    .filter(Boolean)
    .sort();
  assert(broken, "Three versions are needed");
  fs.mkdirSync(folder);
  const disk = path.join(root, "disk");
  fs.mkdirSync(disk);
  run("hdiutil", "attach", image(now), "-nobrowse", "-mountpoint", disk);
  run("ditto", path.join(disk, "SugarChat.app"), app);
  run("hdiutil", "detach", disk, "-force");

  let [sugar, p] = await open();
  await p.fill("#nickname", "Nova");
  await p.fill("#title", "Kept room");
  await p.fill("#port", "47962");
  await p.click("#start");
  await p.waitForSelector("#room");
  await p.fill("#message", "kept chat");
  await p.press("#message", "Enter");
  await p.waitForSelector("#posts article");
  await sugar.close();

  const took = await update(next);
  assert.equal(version(), next);
  run("codesign", "--verify", "--deep", "--strict", app);
  [sugar, p] = await open();
  await p.getByText("Kept room", { exact: true }).click();
  await p.waitForSelector("#room");
  await p.getByText("kept chat", { exact: true }).waitFor();
  await wait(10000);
  assert.equal(state().update, null);
  assert.equal(state().current.v, next);
  await sugar.close();
  console.log(`OK ${now} to ${next} in ${took}, chats kept`);

  await update(broken);
  assert.equal(version(), next);
  assert.equal(
    fs.readFileSync(path.join(profile, "updates/failed.txt"), "utf8"),
    broken + " self-test",
  );
  [sugar, p] = await open();
  await wait(2000);
  assert.deepEqual(state().bad, [broken]);
  console.log("OK broken version refused:", await p.textContent("#toast"));
  await sugar.close();
  assert.deepEqual(fs.readdirSync(folder), ["SugarChat.app"]);
  console.log("Mac updates passed");
  process.exit(0);
})().catch((e) => {
  console.error(e);
  try {
    console.log(version(), JSON.stringify(state()), fs.readdirSync(folder));
    console.log(
      fs.readFileSync(path.join(profile, "updates/failed.txt"), "utf8"),
    );
  } catch {}
  process.exit(1);
});

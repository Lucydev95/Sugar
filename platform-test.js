const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  crypto = require("node:crypto");
const { choose, download, newer } = require("./app/platform");
const ctx = {
  tr: require("./app/lang"),
  prefs: { autoCheck: false },
  activeProfile: { adaptive: true },
  $: () => ({}),
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync("app/network.js", "utf8"), ctx);
let calls = 0;
const j = {
  encoder: {
    configure() {
      calls++;
    },
  },
  config: { bitrate: 3e7 },
};
ctx.tune(j, 30, 500000);
assert.equal(j.config.bitrate, 21600000);
assert(j.forceKey);
for (let n = 0; n < 50; n++) ctx.tune(j, 30, 0);
assert.equal(j.config.bitrate, 3e7);
ctx.activeProfile.adaptive = false;
ctx.tune(j, 30, 500000);
assert.equal(j.config.bitrate, 3e7);
assert(!newer("v0.5.0", "0.5.0"));
assert(!newer("v0.4.99", "0.5.0"));
assert(newer("v0.10.0", "0.5.0"));
const body = Buffer.from("installer"),
  digest = "sha256:" + crypto.createHash("sha256").update(body).digest("hex");
const release = {
  tag_name: "v0.6.0",
  assets: [
    "Sugar-0.6.0-Setup-x64.exe",
    "Sugar-0.6.0-amd64.deb",
    "sugar-chat-0.6.0-1.x86_64.rpm",
    "Sugar-0.6.0-mac-" + (process.arch === "arm64" ? "arm64" : "x64") + ".dmg",
  ].map((name) => ({ name, digest, size: body.length })),
};
for (const [i, asset] of release.assets.entries())
  assert.equal(
    choose(release, "0.5.0", ["win32", "linux", "linux", "darwin"][i], i === 2)
      .name,
    asset.name,
  );
assert(!choose({ ...release, draft: true }, "0.5.0", "win32"));
(async () => {
  const dest = fs.mkdtempSync("check-update-") + "/test";
  const item = choose(release, "0.5.0", "win32");
  global.fetch = async () => new Response(body);
  await assert.rejects(download({ ...item, hash: "0".repeat(64) }, dest));
  assert(!fs.existsSync(dest));
  await download(item, dest);
  assert.deepEqual(fs.readFileSync(dest), body);
  await assert.rejects(download(item, dest));
  console.log(
    "Adaptive bitrate, update selection, integrity and overwrite checks passed",
  );
})();

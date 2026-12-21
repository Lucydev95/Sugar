"use strict";
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  { EventEmitter } = require("node:events");
const { choose, launchUpdate, install } = require("./app/platform");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-update-")),
  body = Buffer.from("installer-fixture"),
  digest = "sha256:" + crypto.createHash("sha256").update(body).digest("hex");
const release = {
  tag_name: "v0.9.0",
  assets: [
    "Sugar-0.9.0-Setup-x64.exe",
    "Sugar-0.9.0-amd64.deb",
    "sugar-chat-0.9.0-1.x86_64.rpm",
  ].map((name) => ({ name, digest, size: body.length })),
};
(async () => {
  for (const bad of [
    { draft: true },
    { prerelease: true },
    { tag_name: "v0.7.0" },
    { tag_name: "v0.8.0" },
    { tag_name: "v0.9.0-beta" },
  ])
    assert.equal(choose({ ...release, ...bad }, "0.8.0", "linux"), null);
  for (const platform of ["linux", "win32"]) {
    const item = choose(release, "0.8.0", platform, false),
      file = path.join(dir, item.name);
    fs.writeFileSync(file, body);
    let starts = 0;
    const spawn = (cmd, args) => {
      starts++;
      if (platform === "win32") assert.deepEqual(args, ["/S", "/WAITPID=123"]);
      else assert.equal(args.at(-1), file);
      return { on() {}, unref() {} };
    };
    assert(launchUpdate(file, item, platform, 123, spawn));
    fs.writeFileSync(file, Buffer.alloc(body.length));
    assert(!launchUpdate(file, item, platform, 123, spawn));
    assert.equal(starts, 1);
  }
  const app = Object.assign(new EventEmitter(), {
    getVersion: () => "0.8.0",
    getPath: () => dir,
  });
  const handlers = {};
  let fetched = 0;
  global.fetch = async (url) => {
    if (url === "https://api.github.com/repos/Lucydev95/Sugar/releases/latest")
      return Response.json(release);
    assert(
      url.startsWith(
        "https://github.com/Lucydev95/Sugar/releases/download/v0.9.0/",
      ),
    );
    fetched++;
    return new Response(body);
  };
  const Module = require("node:module"),
    old = Module._load;
  Module._load = function (x, ...args) {
    if (x === "electron") return { shell: {} };
    return old.call(this, x, ...args);
  };
  install((name, f) => (handlers[name] = f), app);
  Module._load = old;
  const child = require("node:child_process");
  let launches = 0;
  child.spawn = () => {
    launches++;
    return { on() {}, unref() {} };
  };
  assert.equal(await handlers.updates(), "0.9.0");
  assert(!(await handlers.stageUpdate("0.8.1")));
  assert(await handlers.stageUpdate("0.9.0"));
  assert.equal(launches, 0);
  handlers.cancelUpdate();
  app.emit("will-quit");
  assert.equal(launches, 0);
  Module._load = function (x, ...args) {
    if (x === "electron") return { shell: {} };
    return old.call(this, x, ...args);
  };
  install((name, f) => (handlers[name] = f), app);
  Module._load = old;
  await handlers.updates();
  assert(await handlers.stageUpdate("0.9.0"));
  assert.equal(fetched, 1);
  assert.equal(launches, 0);
  app.emit("will-quit");
  assert.equal(launches, 1);
  console.log(
    "Release filter, GitHub origin, verified cache, tamper rejection, defer, cancel and quit passed",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

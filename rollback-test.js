"use strict";
// Update bookkeeping, going back on both systems with stand-ins for the
// installers, cleanup, and downloads from a slow, broken or silent server.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  { EventEmitter } = require("node:events"),
  fs = require("node:fs"),
  http = require("node:http"),
  os = require("node:os"),
  path = require("node:path");
const guard = require("./app/update-guard"),
  rollback = require("./app/rollback"),
  platform = require("./app/platform");
const realFetch = global.fetch;
const base = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-guard-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const names = {
  EXE: (v) => "Sugar-" + v + "-Setup-x64.exe",
  DEB: (v) => "Sugar-" + v + "-amd64.deb",
  RPM: (v) => "sugar-chat-" + v + "-1.x86_64.rpm",
};
const body = (v) => Buffer.from("installer of " + v);
const item = (v, format = "DEB") => ({
  v,
  name: names[format](v),
  size: body(v).length,
  hash: sha(body(v)),
});
let count = 0;
function profile(format, ...kept) {
  const root = path.join(base, "p" + count++);
  fs.mkdirSync(path.join(root, "updates"), { recursive: true });
  for (const v of kept)
    fs.writeFileSync(path.join(root, "updates", names[format](v)), body(v));
  return root;
}
const files = (root) => fs.readdirSync(path.join(root, "updates")).sort();

function states() {
  const root = profile("DEB");
  const stateFile = path.join(root, "update-state.json");
  const empty = { current: null, update: null, bad: [], notice: null };
  assert.deepEqual(guard.read(root), empty);
  const good = item("1.0.1");
  for (const text of [
    "",
    "{",
    "null",
    "[]",
    "7",
    '{"update":7,"bad":{},"notice":[],"current":"x"}',
    JSON.stringify({ update: { from: "../1", to: good } }),
    JSON.stringify({ update: { from: "1.0.1", to: good } }),
    JSON.stringify({ current: { ...good, name: "../" + good.name } }),
    JSON.stringify({ current: { ...good, name: "x.deb" } }),
    JSON.stringify({ current: { ...good, v: "1.0.2" } }),
    JSON.stringify({ current: { ...good, hash: "0" } }),
    JSON.stringify({ current: { ...good, size: -1 } }),
    JSON.stringify({
      current: { ...good, name: good.name + "." + crypto.randomUUID() },
    }),
    JSON.stringify({ bad: ["<b>", 7, null] }),
    JSON.stringify({ notice: { kind: "kept", bad: "<b>", now: "1.0.0" } }),
  ]) {
    fs.writeFileSync(stateFile, text);
    assert.deepEqual(guard.read(root), empty, text);
  }
  fs.rmSync(stateFile);

  // A good update, whose installer becomes the one to go back to.
  guard.edit(root, (s) => (s.current = item("1.0.0")));
  guard.begin(root, "1.0.0", good);
  let { update } = guard.read(root);
  assert.equal(update.previous.v, "1.0.0");
  assert.equal(update.installs, 1);
  guard.edit(root, (s) => {
    guard.settle(s, "1.0.1");
    assert.equal(s.update.to.v, "1.0.1");
    s.bad = ["1.0.1", "0.9.9"];
    guard.confirm(s, "1.0.1");
  });
  assert.deepEqual(guard.read(root), {
    current: good,
    update: null,
    bad: ["0.9.9"],
    notice: null,
  });

  // The kept installer only counts for the version that is running.
  guard.begin(root, "1.0.5", item("1.0.6"));
  assert.equal(guard.read(root).update.previous, null);
  // A version that came from somewhere else ends the bookkeeping.
  guard.edit(root, (s) => guard.settle(s, "2.0.0"));
  assert.equal(guard.read(root).update, null);
  assert.equal(guard.takeNotice(root), "");

  // Setup did not finish twice, then a third time.
  for (const n of [1, 2, 3]) {
    guard.begin(root, "1.0.1", item("1.0.2", "EXE"));
    assert.equal(guard.read(root).update.installs, n);
    guard.edit(root, (s) =>
      guard.settle(s, "1.0.1", { v: "1.0.2", reason: "busy" }),
    );
    assert(guard.read(root).update, "Sugar was open again");
    guard.edit(root, (s) => guard.settle(s, "1.0.1", null));
    assert.equal(guard.read(root).bad.includes("1.0.2"), n === 3);
  }
  assert.equal(
    guard.takeNotice(root),
    "Sugar 1.0.2 could not be installed, so you still have 1.0.1.",
  );
  assert.equal(guard.takeNotice(root), "");
  // One failed self-test is enough. A report about another version is not.
  guard.begin(root, "1.0.1", item("1.0.3", "EXE"));
  guard.edit(root, (s) =>
    guard.settle(s, "1.0.1", { v: "1.0.2", reason: "self-test" }),
  );
  assert(guard.read(root).update);
  guard.edit(root, (s) =>
    guard.settle(s, "1.0.1", { v: "1.0.3", reason: "self-test" }),
  );
  assert.deepEqual(guard.read(root).bad, ["0.9.9", "1.0.2", "1.0.3"]);
  assert.equal(
    guard.takeNotice(root),
    "Sugar 1.0.3 did not start in a test, so you still have 1.0.1.",
  );
  // A folder nobody can write to must not end in an error.
  guard.write(path.join(base, "missing"), guard.read(root));
}

// The guard itself with a fake app.
function starts() {
  const root = profile("DEB");
  const app = (version, lock = true) =>
    Object.assign(new EventEmitter(), {
      quits: 0,
      getVersion: () => version,
      getPath: (x) => (x === "appData" ? base : root),
      commandLine: { hasSwitch: () => true },
      requestSingleInstanceLock: () => lock,
      quit() {
        this.quits++;
      },
    });
  const load = () => {};
  assert.equal(guard.guard(app("1.0.0"), load), load);
  guard.begin(root, "1.0.0", item("1.0.1"));
  const second = app("1.0.1", false);
  guard.guard(second, load)();
  assert.equal(second.quits, 1);
  assert.equal(guard.read(root).update.starts, 0);
  const first = guard.guard(app("1.0.1"), load),
    next = guard.guard(app("1.0.1"), load);
  assert.equal(first.toString(), next.toString());
  assert.equal(guard.read(root).update.starts, 2);
  const third = guard.guard(app("1.0.1"), load);
  assert.notEqual(third.toString(), next.toString());
  // A failed test counts at once.
  guard.begin(root, "1.0.0", item("1.0.1"));
  guard.fail(root);
  assert.equal(guard.guard(app("1.0.1"), load).toString(), third.toString());
  // Going back worked: the old version is running again.
  assert.equal(guard.guard(app("1.0.0"), load), load);
  assert.equal(
    guard.takeNotice(root),
    "Sugar 1.0.1 did not start properly, so 1.0.0 was put back.",
  );
}

async function health() {
  const page = () =>
    Object.assign(new EventEmitter(), {
      getURL: () => "file:///app/index.html",
    });
  async function run(steps) {
    const root = profile("DEB"),
      app = Object.assign(new EventEmitter(), { getVersion: () => "1.0.1" }),
      p = page();
    let recovered = 0;
    guard.begin(root, "1.0.0", item("1.0.1"));
    const before = process.listenerCount("uncaughtException");
    guard.watch(app, root, () => recovered++, 60);
    app.emit("web-contents-created", {}, p);
    await steps(p, app);
    const healthy = !guard.read(root).update;
    p.emit("did-finish-load");
    await wait(80);
    app.emit("before-quit");
    process.removeAllListeners("uncaughtException");
    process.removeAllListeners("unhandledRejection");
    assert.equal(before, 0);
    return healthy;
  }
  assert(
    await run(async (p) => {
      p.emit("did-finish-load");
      await wait(120);
    }),
  );
  assert(
    await run((p, app) => {
      p.emit("did-finish-load");
      app.emit("before-quit");
    }),
    "Closing early is no failure",
  );
  assert(!(await run((p, app) => app.emit("before-quit"))));
  assert(
    !(await run(async (p, app) => {
      const message = "Uncaught SyntaxError: x";
      p.emit("console-message", { level: "error", message });
      p.emit("did-finish-load");
      await wait(120);
      app.emit("before-quit");
    })),
  );
  assert(
    !(await run(async (p, app) => {
      p.emit("did-finish-load");
      p.emit("render-process-gone", {}, {});
      await wait(120);
      app.emit("before-quit");
    })),
  );
}

async function goingBack() {
  // Linux, with the kept package.
  for (const [format, manager] of [
    ["DEB", "/usr/bin/apt-get"],
    ["RPM", "/usr/bin/dnf"],
  ]) {
    const root = profile(format, "1.0.0", "1.0.1");
    guard.edit(root, (s) => (s.current = item("1.0.0", format)));
    guard.begin(root, "1.0.0", item("1.0.1", format));
    guard.fail(root);
    let now = "1.0.1";
    const runs = [];
    const system = {
      os: "linux",
      format,
      installed: () => now,
      run: async (...args) => {
        runs.push(args);
        return 126;
      },
    };
    assert.equal(await rollback.restore(root, system), "cancelled");
    assert.equal(guard.read(root).update.failed, true);
    system.run = async (...args) => {
      runs.push(args);
      return 1;
    };
    assert.equal(await rollback.restore(root, system), "failed");
    system.run = async () => {
      now = "1.0.0";
      return 0;
    };
    assert.equal(await rollback.restore(root, system), "restored");
    assert.deepEqual(runs[1], [
      manager,
      path.join(root, "updates", names[format]("1.0.0")),
      true,
    ]);
    const state = guard.read(root);
    assert.deepEqual(state.bad, ["1.0.1"]);
    assert.equal(state.current.v, "1.0.0");
    assert.equal(await rollback.restore(root, system), "unavailable");
  }
  // Windows, without the installer: exactly this release is fetched. A damaged
  // file under its name is not used.
  const root = profile("EXE", "1.0.1");
  const old = path.join(root, "updates", names.EXE("1.0.0"));
  fs.writeFileSync(old, "x".repeat(body("1.0.0").length));
  guard.begin(root, "1.0.0", item("1.0.1", "EXE"));
  const urls = [];
  let published = body("1.0.0");
  global.fetch = async (url) => {
    urls.push(url);
    if (url.includes("api.github.com"))
      return Response.json({
        tag_name: "v1.0.0",
        assets: [
          {
            name: names.EXE("1.0.0"),
            size: body("1.0.0").length,
            digest: "sha256:" + sha(body("1.0.0")),
          },
        ],
      });
    return new Response(published);
  };
  const setups = [];
  let outcome = "spawn";
  const system = {
    os: "win32",
    format: "EXE",
    spawn(file, args) {
      setups.push([file, args]);
      assert.deepEqual(fs.readFileSync(file), body("1.0.0"));
      const child = Object.assign(new EventEmitter(), { unref() {} });
      setImmediate(() => child.emit(outcome, Error("blocked")));
      return child;
    },
  };
  published = Buffer.alloc(published.length);
  assert.equal(await rollback.restore(root, system), "download");
  assert.equal(setups.length, 0);
  assert(!fs.existsSync(old));
  published = body("1.0.0");
  outcome = "error";
  assert.equal(await rollback.restore(root, system), "failed");
  outcome = "spawn";
  assert.equal(await rollback.restore(root, system), "closing");
  const repo = "https://github.com/Lucydev95/Sugar/releases/download/v1.0.0/";
  assert.deepEqual(
    [...new Set(urls)],
    [
      "https://api.github.com/repos/Lucydev95/Sugar/releases/tags/v1.0.0",
      repo + names.EXE("1.0.0"),
    ],
  );
  assert.deepEqual(setups[1], [
    old,
    ["/S", "/WAITPID=" + process.pid, "/REOPEN"],
  ]);
  guard.edit(root, (s) => guard.settle(s, "1.0.0"));
  assert.deepEqual(guard.read(root).bad, ["1.0.1"]);

  // The dialog: a failed try, another try with the new version, quitting.
  const asked = [];
  async function offer(answers, format = "DEB") {
    const root = profile(format, "1.0.1");
    guard.begin(root, "1.0.0", item("1.0.1", format));
    guard.edit(root, (s) => (s.update.starts = 3));
    global.fetch = async () => {
      throw Error("Offline");
    };
    const app = { whenReady: async () => {}, on() {}, exits: 0 };
    app.exit = () => app.exits++;
    let reopened = 0;
    await rollback.offer(app, root, {
      os: "linux",
      format,
      window: false,
      reopen: () => reopened++,
      dialog: {
        showMessageBox: async (o) => {
          asked.push(o);
          return { response: answers.shift() };
        },
      },
    });
    return { app, reopened, state: guard.read(root) };
  }
  const quit = await offer([0, 2]);
  assert.equal(quit.app.exits, 1);
  assert.equal(quit.state.update.starts, 3);
  assert.equal(asked[1].message, "Sugar 1.0.0 could not be put back.");
  assert.match(asked[1].detail, /Check your internet connection/);
  const retry = await offer([1]);
  assert.equal(retry.reopened, 1);
  assert.equal(retry.state.update.starts, 0);
}

async function cleanup() {
  const root = profile("DEB", "0.9.0", "1.0.0", "1.0.1", "1.0.2", "1.0.3");
  const updates = path.join(root, "updates");
  const partial = names.DEB("1.0.3") + "." + crypto.randomUUID() + ".partial";
  const foreign = [
    "notes.txt",
    "Sugar-0.9.0-amd64.deb.bak",
    // Windows and Mac would take this for the package itself.
    ...(["win32", "darwin"].includes(process.platform)
      ? []
      : ["sugar-0.9.0-amd64.deb"]),
    "photo.partial",
    "Sugar-0.9.0-Setup.exe",
  ].sort();
  for (const name of [partial, names.RPM("0.9.0"), ...foreign])
    fs.writeFileSync(path.join(updates, name), "x");
  fs.mkdirSync(path.join(updates, names.EXE("0.8.0")));
  const expect = (...versions) =>
    assert.deepEqual(
      files(root),
      [
        ...versions.map(names.DEB),
        ...foreign,
        // A folder is not ours either.
        names.EXE("0.8.0"),
      ].sort(),
    );
  guard.edit(root, (s) => (s.bad = ["1.0.3"]));
  guard.begin(root, "1.0.0", item("1.0.1"));
  // 1.0.1 is not confirmed yet, so 1.0.0 stays. 1.0.2 waits. 1.0.3 is bad.
  await rollback.tidy(updates, root, "1.0.1");
  expect("1.0.0", "1.0.1", "1.0.2");
  guard.edit(root, (s) => guard.confirm(s, "1.0.1"));
  await rollback.tidy(updates, root, "1.0.1");
  expect("1.0.1", "1.0.2");
  await rollback.tidy(updates, root, "1.0.2");
  expect("1.0.2");
  await rollback.tidy(path.join(root, "missing"), root, "1.0.2");
}

// The handlers behind the page, as on this system.
async function handlers() {
  const root = profile("DEB"),
    handle = {};
  const app = Object.assign(new EventEmitter(), {
    getVersion: () => "1.0.0",
    getPath: () => root,
    quit() {},
  });
  const Module = require("node:module"),
    load = Module._load;
  Module._load = function (x, ...rest) {
    return x === "electron" ? { shell: {} } : load.call(this, x, ...rest);
  };
  let result = "failed",
    latest = "1.0.1",
    offline = false;
  platform.install(
    (name, fn) => (handle[name] = fn),
    app,
    { isVisible: () => true, on() {} },
    async () => result,
  );
  Module._load = load;
  const format = platform.installerFormat();
  if (process.platform !== "linux" || !format) return;
  const urls = [];
  global.fetch = async (url) => {
    urls.push(url);
    if (offline) throw Error("Offline");
    const tag = /tags\/v(.+)$/.exec(url)?.[1] || latest;
    if (url.includes("api.github.com"))
      return Response.json({
        tag_name: "v" + tag,
        assets: [
          {
            name: names[format](tag),
            size: body(tag).length,
            digest: "sha256:" + sha(body(tag)),
          },
        ],
      });
    return new Response(body(/download\/v([\d.]+)/.exec(url)[1]));
  };
  assert.equal(await handle.updates(), "1.0.1");
  assert(await handle.stageUpdate("1.0.1"));
  assert.equal(await handle.installLinux("1.0.2"), "unavailable");
  assert.equal(await handle.installLinux("1.0.1"), "failed");
  assert.equal(guard.read(root).update, null);
  // Without a connection the waiting update stays usable.
  offline = true;
  await assert.rejects(handle.updates());
  offline = false;
  assert(await handle.stageUpdate("1.0.1"));
  // The release was withdrawn after the download.
  latest = "1.0.0";
  assert.equal(await handle.updates(), "");
  assert.equal(await handle.installLinux("1.0.1"), "unavailable");
  latest = "1.0.1";
  await handle.updates();
  assert(await handle.stageUpdate("1.0.1"));
  assert.equal(await handle.restoreUpdate(), "unavailable");
  // The new version fails its test. pkexec or the package is missing here, so
  // the old one cannot be installed. The page can only ask for another try.
  result = "unhealthy";
  const child = require("node:child_process"),
    spawn = child.spawn,
    asked = [];
  child.spawn = (cmd, args) => {
    asked.push([cmd, args]);
    const c = new EventEmitter();
    setImmediate(() => c.emit("close", 126));
    return c;
  };
  assert.equal(await handle.installLinux("1.0.1"), "broken");
  assert.equal(await handle.restoreUpdate("/etc/passwd"), "broken");
  child.spawn = spawn;
  assert.equal(asked.length, 2);
  for (const [cmd, args] of asked) {
    assert.equal(cmd, "/usr/bin/pkexec");
    assert.equal(
      args.at(-1),
      path.join(root, "updates", names[format]("1.0.0")),
    );
  }
  assert.equal(guard.read(root).update.failed, true);
  // Not offered again, except when someone asks. A newer one is fine.
  assert.equal(await handle.updates(false), "");
  assert.equal(await handle.updates(true), "1.0.1");
  latest = "1.0.2";
  assert.equal(await handle.updates(), "1.0.2");
}

async function downloads() {
  global.fetch = realFetch;
  const data = crypto.randomBytes(300000),
    asset = { size: data.length, hash: sha(data) };
  let requests = 0,
    mode;
  const server = http.createServer(async (req, res) => {
    const n = ++requests;
    if (mode === "missing") return res.writeHead(404).end();
    if (mode === "busy" && n < 3) return res.writeHead(503).end();
    res.writeHead(200, { "content-length": data.length });
    if (mode === "silent") return res.write(data.subarray(0, 1000));
    if (mode === "stalls once" && n === 1)
      return res.write(data.subarray(0, 1000));
    if (mode === "breaks once" && n === 1) {
      res.write(data.subarray(0, 100000));
      return setTimeout(() => res.destroy(), 50);
    }
    if (mode === "wrong") return res.end(Buffer.alloc(data.length));
    if (mode === "slow") {
      // Longer than the time limit in total, but never silent for that long.
      for (let i = 0; i < 10; i++) {
        res.write(data.subarray(i * 30000, (i + 1) * 30000));
        await wait(100);
      }
      return res.end();
    }
    res.end(data);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  asset.url = "http://127.0.0.1:" + server.address().port + "/";
  const dir = path.join(base, "downloads"),
    dest = path.join(dir, "file");
  fs.mkdirSync(dir);
  const go = (options) => {
    requests = 0;
    fs.rmSync(dest, { force: true });
    return platform.download(asset, dest, {
      stall: 400,
      pause: 10,
      tries: 3,
      ...options,
    });
  };
  for (const [name, expected] of [
    ["slow", 1],
    ["stalls once", 2],
    ["breaks once", 2],
    ["busy", 3],
  ]) {
    mode = name;
    await go();
    assert.deepEqual(fs.readFileSync(dest), data, name);
    assert.equal(requests, expected, name);
    assert.deepEqual(fs.readdirSync(dir), ["file"], name);
  }
  for (const [name, expected, message] of [
    ["silent", 3, /interrupted/],
    ["missing", 1, /failed/],
    ["wrong", 1, /Integrity/],
  ]) {
    mode = name;
    await assert.rejects(go(), message);
    assert.equal(requests, expected, name);
    assert.deepEqual(fs.readdirSync(dir), [], name);
  }
  // Turning automatic updates off ends the download.
  mode = "silent";
  const stop = new AbortController();
  setTimeout(() => stop.abort(), 100);
  const start = Date.now();
  await assert.rejects(go({ stall: 20000, signal: stop.signal }));
  assert(Date.now() - start < 3000);
  assert.deepEqual(fs.readdirSync(dir), []);
  mode = "";
  requests = 0;
  await assert.rejects(
    platform.download({ ...asset, size: 2 ** 52 }, dest),
    /disk space/,
  );
  assert.equal(requests, 0);
  // An existing file is never replaced.
  fs.writeFileSync(dest, "mine");
  await assert.rejects(platform.download(asset, dest), /Existing/);
  assert.equal(fs.readFileSync(dest, "utf8"), "mine");
  // The check reads a large file in parts while the app keeps running.
  const big = path.join(dir, "big");
  fs.writeFileSync(big, Buffer.alloc(200000000, 7));
  const about = { size: 200000000, hash: sha(fs.readFileSync(big)) };
  let turns = 0;
  const timer = setInterval(() => turns++, 5);
  assert(await platform.matches(big, about));
  clearInterval(timer);
  assert(turns > 5, "The check held up the app");
  assert(platform.verified(big, about));
  fs.symlinkSync(big, big + "-link");
  assert(!(await platform.matches(big + "-link", about)));
  assert(!platform.verified(big + "-link", about));
  server.closeAllConnections();
  server.close();
}

(async () => {
  try {
    states();
    starts();
    await health();
    await goingBack();
    await cleanup();
    await handlers();
    await downloads();
    console.log(
      "Update state, failed starts, going back, cleanup and downloads passed",
    );
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

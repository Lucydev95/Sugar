"use strict";
// Real Electron starts: the self-test with a good app and with broken copies,
// and versions that fail with a profile until the previous one is put back.
// Only the approval, the package manager and the dialog answers are stand-ins.
const { _electron } = require("playwright");
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawn } = require("node:child_process"),
  { once } = require("node:events");
const { check } = require("./app/self-test");
const guard = require("./app/update-guard");
const exe = path.resolve("linux/electron");
const base = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-rollback-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(test, what, ms = 40000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await test()) return;
    await wait(150);
  }
  throw Error("Timed out: " + what);
}
let copies = 0;
function copy(version, change) {
  const dir = path.join(base, "app" + copies++);
  fs.cpSync("app", dir, { recursive: true });
  const file = path.join(dir, "package.json");
  fs.writeFileSync(
    file,
    JSON.stringify({ ...JSON.parse(fs.readFileSync(file)), version }),
  );
  change?.(dir);
  return dir;
}
const append = (name, text) => (dir) =>
  fs.appendFileSync(path.join(dir, name), text);
const temporary = () =>
  fs.readdirSync(os.tmpdir()).filter((x) => /^sugar-(self|check)/.test(x));

async function selfTests() {
  const good = copy("1.0.1");
  // A running Sugar must neither notice the test nor get in its way.
  const profile = path.join(base, "running");
  const running = await _electron.launch({
    executablePath: exe,
    args: ["app", "--no-sandbox", "--user-data-dir=" + profile],
  });
  const p = await running.firstWindow();
  await p.waitForSelector("#setupOptions");
  let started = Date.now();
  const before = temporary();
  assert.equal(await check(exe, "1.0.1", [good, "--no-sandbox"]), true);
  console.log("Good version passed in " + (Date.now() - started) + " ms");
  assert.equal(await check(exe, "1.0.2", [good, "--no-sandbox"]), false);
  assert.deepEqual(temporary(), before, "Temporary profiles were left");
  assert(await p.isVisible("#setupOptions"));
  await running.close();
  for (const [what, change, limit] of [
    ["syntax error in a page script", append("social.js", "\n}{")],
    ["error at the end of a page script", append("party.js", "\nnope();")],
    ["missing page script", (d) => fs.rmSync(path.join(d, "inbox.js"))],
    ["missing room server", (d) => fs.rmSync(path.join(d, "rally-core"))],
    [
      "damaged room server",
      (d) => fs.writeFileSync(path.join(d, "rally-core"), "\x7fELF"),
    ],
    ["throwing main.js", append("main.js", '\nthrow Error("broken");')],
    ["syntax error in main.js", append("main.js", "\n}{")],
    ["missing preload", (d) => fs.rmSync(path.join(d, "preload.js"))],
    [
      "endless start",
      append("client.js", "\nfor (;;) {}"),
      // The old version ends a test that never answers.
      12000,
    ],
  ]) {
    started = Date.now();
    const app = copy("1.0.1", change);
    assert.equal(
      await check(exe, "1.0.1", [app, "--no-sandbox"], limit),
      false,
      what,
    );
    console.log("Rejected: " + what + " in " + (Date.now() - started) + " ms");
  }
  assert.equal(await check(path.join(base, "none"), "1.0.1"), false);
  assert.deepEqual(temporary(), before);
}

// Loaded into the main process. Answers dialogs and plays the package manager.
function standIns(name, { answers, good, target }) {
  const file = path.join(base, name + ".js"),
    log = path.join(base, name + ".log");
  fs.writeFileSync(
    file,
    `if (process.type === "browser") {
  const fs = require("fs"), cp = require("child_process"), { EventEmitter } = require("events");
  const log = (x) => fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(x) + "\\n");
  log({ start: process.pid, version: JSON.parse(fs.readFileSync(${JSON.stringify(target)} + "/package.json")).version });
  global.fetch = async (url) => { log({ url: String(url) }); throw Error("Offline"); };
  const answers = ${JSON.stringify(answers)};
  const Module = require("module"), load = Module._load;
  Module._load = function (x, ...rest) {
    const m = load.call(this, x, ...rest);
    if (x === "electron" && m.dialog && !m.dialog.fake) {
      m.dialog.fake = true;
      m.dialog.showMessageBox = async (o) => {
        log({ dialog: o.message, detail: o.detail, buttons: o.buttons });
        return { response: answers.length ? answers.shift() : 2 };
      };
    }
    return m;
  };
  const spawn = cp.spawn, read = fs.readFileSync;
  fs.readFileSync = (f, ...rest) =>
    read(f === "/opt/sugar-chat/resources/app/package.json" ? ${JSON.stringify(target + "/package.json")} : f, ...rest);
  cp.spawn = (cmd, args, ...rest) => {
    if (cmd !== "/usr/bin/pkexec") return spawn(cmd, args, ...rest);
    log({ pkexec: args });
    fs.cpSync(${JSON.stringify(good)}, ${JSON.stringify(target)}, { recursive: true });
    const child = new EventEmitter();
    setTimeout(() => child.emit("close", 0), 50);
    return child;
  };
}`,
  );
  return {
    file,
    lines: () =>
      fs.existsSync(log)
        ? fs
            .readFileSync(log, "utf8")
            .trim()
            .split("\n")
            .map((x) => JSON.parse(x))
        : [],
  };
}
const started = [];
function open(app, profile, fake, extra = []) {
  const child = spawn(
    exe,
    [app, "--no-sandbox", "--user-data-dir=" + profile, ...extra],
    {
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, NODE_OPTIONS: "--require " + fake.file },
    },
  );
  started.push(child.pid);
  return child;
}
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return !/^State:\s+Z/m.test(
      fs.readFileSync("/proc/" + pid + "/status", "utf8"),
    );
  } catch {
    return false;
  }
};
// An update from 1.0.0 to 1.0.1 that was just installed, with both packages.
function prepare(name) {
  const profile = path.join(base, name),
    updates = path.join(profile, "updates");
  fs.mkdirSync(updates, { recursive: true });
  const pack = (v) => {
    const body = Buffer.from("package " + v),
      item = {
        v,
        name: "Sugar-" + v + "-amd64.deb",
        size: body.length,
        hash: crypto.createHash("sha256").update(body).digest("hex"),
      };
    fs.writeFileSync(path.join(updates, item.name), body);
    return item;
  };
  const old = pack("1.0.0"),
    next = pack("1.0.1");
  guard.edit(profile, (s) => (s.current = old));
  guard.begin(profile, "1.0.0", next);
  return { profile, updates };
}

async function failedStarts() {
  const good = copy("1.0.0"),
    broken = copy("1.0.1", append("social.js", "\n}{"));
  const { profile, updates } = prepare("failing");
  fs.mkdirSync(path.join(profile, "rooms"));
  fs.writeFileSync(path.join(profile, "rooms", "chat.jsonl"), "history\n");
  const fake = standIns("failing", { answers: [0], good, target: broken });
  // Two starts with a page that has errors, closed or killed by the person.
  for (const [n, how] of [
    [1, "SIGTERM"],
    [2, "SIGKILL"],
  ]) {
    const child = open(broken, profile, fake);
    await until(() => guard.read(profile).update.starts === n, "start " + n);
    await wait(6000);
    if (n === 1) {
      // Opening Sugar again is not another start.
      const [code] = await once(open(broken, profile, fake), "exit");
      assert.equal(code, 0);
      assert.equal(guard.read(profile).update.starts, 1);
    }
    child.kill(how);
    await once(child, "exit");
    assert.equal(guard.read(profile).update.to.v, "1.0.1");
  }
  assert(!fake.lines().some((x) => x.dialog));
  const third = open(broken, profile, fake);
  await once(third, "exit");
  const seen = fake.lines();
  const asked = seen.filter((x) => x.dialog);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].dialog, "Sugar 1.0.1 did not start properly.");
  assert.deepEqual(asked[0].buttons, [
    "Go back to 1.0.0",
    "Try 1.0.1 again",
    "Quit",
  ]);
  assert.deepEqual(
    seen.find((x) => x.pkexec),
    {
      pkexec: [
        "--disable-internal-agent",
        "/usr/bin/apt-get",
        "install",
        "-y",
        "--allow-downgrades",
        path.join(updates, "Sugar-1.0.0-amd64.deb"),
      ],
    },
  );
  // The old version opens by itself and says what happened.
  await until(
    () => fake.lines().filter((x) => x.start).length >= 5,
    "reopened app",
  );
  const last = fake.lines().findLast((x) => x.start);
  started.push(last.start);
  assert.equal(last.version, "1.0.0");
  await until(
    () => !guard.read(profile).notice && fake.lines().some((x) => x.url),
    "notice read by the page",
  );
  assert(alive(last.start));
  const state = guard.read(profile);
  assert.deepEqual(state.bad, ["1.0.1"]);
  assert.equal(state.update, null);
  assert.equal(state.current.v, "1.0.0");
  await until(
    () => !fs.existsSync(path.join(updates, "Sugar-1.0.1-amd64.deb")),
    "removal of the bad package",
  );
  assert(fs.existsSync(path.join(updates, "Sugar-1.0.0-amd64.deb")));
  assert.equal(
    fs.readFileSync(path.join(profile, "rooms", "chat.jsonl"), "utf8"),
    "history\n",
  );
  process.kill(last.start, "SIGTERM");
  await until(() => !alive(last.start), "end");
  console.log("Two failed starts led back to 1.0.0 with the chat intact");
}

async function throwing() {
  const good = copy("1.0.0"),
    broken = copy("1.0.1", append("main.js", '\nthrow Error("broken");'));
  fs.rmSync(path.join(broken, "room.js"));
  const { profile } = prepare("throwing");
  const fake = standIns("throwing", { answers: [2], good, target: broken });
  // No window at all, so the question comes during the first start.
  const [code] = await once(open(broken, profile, fake), "exit");
  assert.equal(code, 0);
  assert.equal(fake.lines().filter((x) => x.dialog).length, 1);
  assert.equal(guard.read(profile).update.starts, 1);
  console.log("A version without a window asks right away, and Quit keeps it");
}

async function healthy() {
  const app = copy("1.0.1");
  const { profile, updates } = prepare("healthy");
  const fake = standIns("healthy", { answers: [], good: app, target: app });
  let child = open(app, profile, fake);
  await until(() => !guard.read(profile).update, "healthy version");
  assert.equal(guard.read(profile).current.v, "1.0.1");
  child.kill("SIGTERM");
  await once(child, "exit");
  child = open(app, profile, fake);
  await until(
    () => !fs.existsSync(path.join(updates, "Sugar-1.0.0-amd64.deb")),
    "cleanup",
  );
  assert.deepEqual(fs.readdirSync(updates), ["Sugar-1.0.1-amd64.deb"]);
  child.kill("SIGTERM");
  await once(child, "exit");
  // A state file nobody can read is no reason not to start.
  fs.writeFileSync(path.join(profile, "update-state.json"), "{broken");
  const count = fake.lines().filter((x) => x.url).length;
  child = open(app, profile, fake);
  await until(
    () => fake.lines().filter((x) => x.url).length > count,
    "start with a damaged state file",
  );
  child.kill("SIGTERM");
  await once(child, "exit");
  assert(!fake.lines().some((x) => x.dialog));
  console.log("A healthy version is confirmed and only its installer stays");
}

(async () => {
  try {
    await selfTests();
    await failedStarts();
    await throwing();
    await healthy();
    console.log("Self-tests, failed starts, rollback and cleanup passed");
  } finally {
    for (const pid of started) if (alive(pid)) process.kill(pid, "SIGKILL");
    fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

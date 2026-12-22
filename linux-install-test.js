"use strict";
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawn } = require("node:child_process"),
  { once } = require("node:events");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { installLinux, reopenAfterExit } = require("./app/linux-install");
const deb = { name: "Sugar-0.9.3-amd64.deb", v: "0.9.3" };
const rpm = { name: "sugar-chat-0.9.3-1.x86_64.rpm", v: "0.9.3" };
// Simulated package manager and disk. Nothing is installed.
async function attempt(item, { code = 0, version = item.v, missing } = {}) {
  const seen = { managers: [], reopened: null, quit: 0 };
  const app = { quit: () => seen.quit++ };
  const files = {
    existsSync: (file) => file !== missing,
    readFileSync: () => JSON.stringify({ name: "sugar-chat", version }),
    accessSync: (file) => {
      if (file === missing) throw Error("Missing");
    },
  };
  const run = async (manager) => {
    seen.managers.push(manager);
    return code;
  };
  const reopen = async (executable) => (seen.reopened = executable);
  seen.result = await installLinux(
    "/tmp/" + item.name,
    item,
    app,
    run,
    files,
    reopen,
  );
  return seen;
}
// The new process must start only after the old one exits, and must keep the
// ability to gain privileges that the sandbox and pkexec rely on.
async function reopens() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-reopen-"));
  const target = path.join(dir, "electron"),
    out = path.join(dir, "out");
  fs.writeFileSync(
    target,
    `#!/bin/sh\ngrep NoNewPrivs /proc/$$/status > "${out}.tmp"; mv "${out}.tmp" "${out}"\n`,
    { mode: 0o755 },
  );
  const old = spawn(process.execPath, [
    "-e",
    `require(${JSON.stringify(require.resolve("./app/linux-install"))})
      .reopenAfterExit(${JSON.stringify(target)}).then(() => setTimeout(() => {}, 1200));`,
  ]);
  const exited = once(old, "exit");
  await wait(800);
  assert(!fs.existsSync(out), "Reopened before the old process exited");
  await exited;
  for (let i = 0; i < 50 && !fs.existsSync(out); i++) await wait(100);
  assert.match(fs.readFileSync(out, "utf8"), /NoNewPrivs:\s*0/);
  fs.rmSync(dir, { recursive: true });
}
(async () => {
  for (const [item, manager] of [
    [deb, "/usr/bin/apt-get"],
    [rpm, "/usr/bin/dnf"],
  ]) {
    const done = await attempt(item);
    assert.equal(done.result, "restarting");
    assert.deepEqual(done.managers, [manager]);
    assert.equal(done.reopened, "/opt/sugar-chat/electron");
    assert.equal(done.quit, 1);
    const absent = await attempt(item, { missing: manager });
    assert.equal(absent.result, "unavailable");
    assert.equal(absent.managers.length, 0);
  }
  for (const [options, result] of [
    [{ missing: "/usr/bin/pkexec" }, "unavailable"],
    [{ code: 126 }, "cancelled"],
    [{ code: 127 }, "denied"],
    [{ code: 1 }, "failed"],
    [{ version: "0.9.2" }, "unchanged"],
    [{ missing: "/opt/sugar-chat/electron" }, "restartFailed"],
  ]) {
    const outcome = await attempt(deb, options);
    assert.equal(outcome.result, result);
    assert.equal(outcome.quit, 0, result + " must keep Sugar running");
    assert.equal(outcome.reopened, null);
  }
  if (process.platform === "linux") await reopens();
  console.log(
    "Linux in-app install, cancellation, denial, missing tools and unchanged versions passed",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

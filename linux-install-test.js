"use strict";
const assert = require("node:assert/strict");
const { installLinux } = require("./app/linux-install");
const deb = { name: "Sugar-0.9.3-amd64.deb", v: "0.9.3" };
const rpm = { name: "sugar-chat-0.9.3-1.x86_64.rpm", v: "0.9.3" };
// Simulated package manager and disk. Nothing is installed.
async function attempt(item, { code = 0, version = item.v, missing } = {}) {
  const seen = { managers: [], relaunch: null, quit: 0 };
  const app = {
    relaunch: (options) => (seen.relaunch = options),
    quit: () => seen.quit++,
  };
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
  seen.result = await installLinux("/tmp/" + item.name, item, app, run, files);
  return seen;
}
(async () => {
  for (const [item, manager] of [
    [deb, "/usr/bin/apt-get"],
    [rpm, "/usr/bin/dnf"],
  ]) {
    const done = await attempt(item);
    assert.equal(done.result, "restarting");
    assert.deepEqual(done.managers, [manager]);
    assert.deepEqual(done.relaunch, {
      execPath: "/opt/sugar-chat/electron",
      args: [],
    });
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
    assert.equal(outcome.relaunch, null);
  }
  console.log(
    "Linux in-app install, cancellation, denial, missing tools and unchanged versions passed",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

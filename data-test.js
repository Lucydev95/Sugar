"use strict";
// Keeping and deleting the data on this computer. Nothing real is removed.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawn } = require("node:child_process");
const { install, eraseAfterExit } = require("./app/data-main");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-data-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(answers, options = {}) {
  const seen = { asked: [], erased: [], removed: [], quit: 0, login: [] };
  const handlers = {};
  let installed = true;
  install(
    (name, fn) => (handlers[name] = fn),
    {
      app: {
        getPath: () => "/home/me/.config/-Sugar-",
        quit: () => seen.quit++,
      },
      shell: { openPath: async () => "" },
      dialog: {
        showMessageBox: async (_, text) => {
          seen.asked.push(text);
          const answer = answers.shift();
          return {
            response: answer ? text.buttons.indexOf(answer) : text.cancelId,
          };
        },
      },
    },
    null,
    {
      format: options.format ?? "RPM",
      files: { existsSync: (f) => f !== options.missing },
      erase: async (folder) => seen.erased.push(folder),
      remove: async (rpm) => {
        seen.removed.push(rpm);
        installed = options.stays === true;
        return options.code ?? 0;
      },
      version: () => (installed ? "1.2.0" : ""),
      login: () => ({ set: (x) => seen.login.push(x) }),
    },
  );
  seen.info = handlers.dataInfo();
  seen.result = await handlers[options.action || "uninstall"]();
  return seen;
}
(async () => {
  const keep = "Uninstall and keep my chats",
    all = "Delete everything",
    folder = "/home/me/.config/-Sugar-";
  let r = await run([keep]);
  assert.deepEqual([r.removed, r.erased, r.quit], [[true], [], 1]);
  assert.deepEqual(r.login, [{ enabled: false }]);
  // Keeping is what Enter does, and Escape does nothing.
  assert.equal(r.asked[0].buttons[r.asked[0].defaultId], keep);
  assert.equal(r.asked[0].buttons[r.asked[0].cancelId], "Cancel");
  r = await run([all, all], { format: "DEB" });
  assert.deepEqual([r.removed, r.erased, r.quit], [[false], [folder], 1]);
  assert.equal(r.asked[1].defaultId, 0);
  assert.equal(r.asked[1].buttons[0], "Cancel");
  for (const [answers, options] of [
    [[], {}],
    [[all], {}],
    [[all, all], { code: 126, stays: true }],
    [[all, all], { code: 127, stays: true }],
    [[all, all], { code: 1, stays: true }],
  ]) {
    r = await run(answers, options);
    assert.deepEqual([r.result, r.erased, r.quit], [false, [], 0]);
  }
  r = await run([keep], { missing: "/usr/bin/pkexec" });
  assert.deepEqual([r.info.removable, r.asked.length], [false, 0]);
  assert.equal((await run([], { format: "EXE" })).info.removable, false);
  r = await run([all], { action: "eraseData" });
  assert.deepEqual([r.erased, r.removed, r.quit], [[folder], [], 1]);
  r = await run([], { action: "eraseData" });
  assert.deepEqual([r.erased, r.quit], [[], 0]);
  console.log("Questions, defaults and refusals passed");

  // The real deletion waits for the program to close.
  for (const mode of process.platform === "win32" ? ["node"] : ["sh", "node"]) {
    const data = path.join(root, "it's $HOME data " + mode);
    fs.mkdirSync(path.join(data, "rooms"), { recursive: true });
    fs.writeFileSync(path.join(data, "rooms", "a"), "chat");
    const program = spawn(process.execPath, ["-e", "setTimeout(()=>{},2500)"]);
    if (mode === "sh") await eraseAfterExit(data, { pid: program.pid });
    else
      spawn(process.execPath, ["app/erase.js", String(program.pid), data], {
        stdio: "ignore",
      });
    await wait(1200);
    assert(fs.existsSync(path.join(data, "rooms", "a")), "deleted too early");
    for (let n = 0; n < 40 && fs.existsSync(data); n++) await wait(200);
    assert(!fs.existsSync(data), "not deleted");
  }
  assert.throws(() => eraseAfterExit("/"), /Unknown/);
  assert.throws(() => eraseAfterExit("data"), /Unknown/);
  fs.rmSync(root, { recursive: true });
  console.log("Deleting after Sugar has closed passed");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

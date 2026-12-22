const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
let started = 0,
  stopped = 0,
  expire;
const sent = [];
const ctx = vm.createContext({
  crypto: require("node:crypto"),
  users: ["a", "b", "c"].map((id) => ({ id })),
  me: "a",
  display: { getTracks: () => [] },
  MediaStream: class {},
  button: () => ({}),
  el: () => ({}),
  $: () => ({ close() {}, append() {}, replaceChildren() {} }),
  notice() {},
  api: { send: (e) => sent.push(e) },
  setTimeout: (cb) => (expire = cb),
  clearTimeout() {},
  setInterval() {},
  clearInterval() {},
  MediaRecorder: class {
    start() {
      started++;
    }
    stop() {
      stopped++;
    }
  },
});
vm.runInContext(fs.readFileSync("app/record.js", "utf8"), ctx);
const current = () => vm.runInContext("request", ctx);
ctx.ask("Record");
const stale = current().id;
expire();
assert.equal(current(), null);
assert.equal(started, 0);
ctx.ask("Replay");
const id = current().id;
for (const from of ["a", "b", "b", "other"])
  ctx.recordingSignal(from, { id, action: "yes" });
ctx.recordingSignal("c", { id: stale, action: "yes" });
assert.equal(started, 0);
ctx.recordingSignal("c", { id, action: "yes" });
assert.equal(started, 1);
for (let i = 0; i < 8; i++) current().rotate();
assert.equal(current().buffers.length, 2);
ctx.recordingSignal("b", { id, action: "no" });
assert.equal(current(), null);
assert.equal(stopped, started);
ctx.ask("Record");
ctx.users.pop();
ctx.checkRoster();
assert.equal(current(), null);
console.log(
  "Timeout, unanimous consent, stale and duplicate replies, replay rotation, withdrawal and roster changes passed",
);

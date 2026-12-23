const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
let started = 0,
  stopped = 0,
  expire;
const sent = [],
  node = () => ({ after() {}, append() {}, replaceChildren() {}, close() {} });
const ctx = vm.createContext({
  tr: require("./app/lang"),
  crypto: require("node:crypto"),
  TextEncoder,
  users: ["a", "b", "c"].map((id) => ({ id })),
  me: "a",
  display: { getTracks: () => [] },
  MediaStream: class {},
  prefs: { clipSeconds: 30, clipKey: false },
  peers: new Map(),
  transfers: node(),
  document: { querySelectorAll: () => [] },
  button: node,
  el: node,
  $: node,
  notice() {},
  api: { send: (e) => sent.push(e), onClip() {}, clipKey: async () => true },
  setTimeout: (cb) => (expire = cb),
  clearTimeout() {},
  MediaRecorder: class {
    constructor(_, options) {
      this.options = options;
    }
    start() {
      started++;
    }
    stop() {
      stopped++;
    }
  },
});
for (const file of ["record", "clips"])
  vm.runInContext(fs.readFileSync("app/" + file + ".js", "utf8"), ctx);
const current = () => vm.runInContext("request", ctx);
const asks = () =>
  sent.map((m) => m.data.record).filter((r) => r.action === "ask");
// One second of video as a cluster of unknown size that opens with a keyframe.
const cluster = (second) =>
  Buffer.concat([
    Buffer.from("1f43b67501ffffffffffffffe784", "hex"),
    Buffer.from([0, 0, (second * 1000) >> 8, (second * 1000) & 255]),
    Buffer.from("a38581000080ff", "hex"),
  ]);
const head = Buffer.from(
  "1a45dfa380" + "1853806701ffffffffffffff" + "1654ae6b88ae86d78101838101",
  "hex",
);
(async () => {
  ctx.ask("Record");
  assert.equal(asks().at(-1).share, undefined);
  const stale = current().id;
  expire();
  assert.equal(current(), null);
  assert.equal(started, 0);
  ctx.ask("Replay");
  const id = current().id;
  assert.equal(asks().at(-1).seconds, 30);
  assert.equal(asks().at(-1).share, true);
  const yes = { action: "yes", share: true };
  for (const from of ["a", "b", "b", "other"])
    ctx.recordingSignal(from, { id, ...yes });
  ctx.recordingSignal("c", { id: stale, ...yes });
  assert.equal(started, 0);
  ctx.recordingSignal("c", { id, ...yes });
  assert.equal(started, 1);
  assert.equal(current().share, true);
  assert.equal(current().buffers.length, 1);
  const { rec, ring } = current().buffers[0];
  assert.equal(rec.options.videoKeyFrameIntervalDuration, 2000);
  rec.ondataavailable({ data: new Blob([head]) });
  for (let i = 0; i < 60; i++)
    rec.ondataavailable({ data: new Blob([cluster(i)]) });
  await current().buffers[0].queue;
  assert.equal(ring.seconds, 30);
  assert(ring.size < 31 * 30);
  ctx.recordingSignal("b", { id, action: "no" });
  assert.equal(current(), null);
  assert.equal(stopped, started);
  ctx.ask("Replay");
  ctx.recordingSignal("b", { id: current().id, ...yes });
  ctx.recordingSignal("c", { id: current().id, action: "yes" });
  assert(current().live && current().share === false);
  ctx.finishRecording(false);
  assert.equal(stopped, started);
  ctx.ask("Record");
  ctx.users.pop();
  ctx.checkRoster();
  assert.equal(current(), null);
  console.log(
    "Timeout, unanimous consent, stale and duplicate replies, replay rotation, sharing consent, withdrawal and roster changes passed",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

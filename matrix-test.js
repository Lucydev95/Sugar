const assert = require("node:assert/strict");
const vm = require("node:vm"),
  fs = require("fs");
let selected, opts, sender, track, profile;
const nodes = {};
const node = () => ({
  dataset: {},
  insertBefore() {},
  append() {},
  prepend() {},
  replaceChildren() {},
  setAttribute() {},
  addEventListener() {},
  classList: { toggle() {} },
  children: [],
  close() {},
});
const env = {
  tr: require("./app/lang"),
  $: (id) => (nodes[id] ??= node()),
  group: node,
  el: node,
  modal: node,
  button: (root, text, fn) => {
    const b = node();
    b.onclick = fn;
    if (text === "Select a source") nodes.begin = b;
    if (text === "Demo") selected = b;
    return b;
  },
  reportTimer: null,
  quality: () => {},
  selectField: node,
  gameTitle: () => false,
  api: {
    audioApps: async () => [],
    sources: async () => [{ id: "screen:1", name: "Demo" }],
    select: async () => {},
  },
  devices: {
    enumerateDevices: async () => [],
    getDisplayMedia: async (o) => {
      opts = o;
      return { getVideoTracks: () => [track], getAudioTracks: () => [] };
    },
  },
  RTCRtpReceiver: { getCapabilities: () => ({ codecs: [] }) },
  setTimeout: () => {},
  setInterval: () => {},
  navigator: {},
  notice: () => {},
  audioInputs: () => [],
  label: () => {},
  me: "x",
  prefs: {},
  display: null,
  updateMedia() {},
  endAppSound() {},
  tracksOff() {},
  hidesIp: () => false,
  inviteChooser: () => () => {},
  console,
};
vm.createContext(env);
for (const name of ["stream", "picker"])
  vm.runInContext(fs.readFileSync("app/" + name + ".js", "utf8"), env);
let tests = 0;
(async () => {
  for (const size of [720, 1080, 1440, 2160])
    for (const fps of [15, 30, 60, 120])
      for (const mbps of [4, 8, 15, 30, 50])
        for (const priority of ["game", "detail", "motion"]) {
          env.display = null;
          env.prefs = { size, fps, mbps, priority };
          track = {
            readyState: "live",
            getSettings: () => ({}),
            applyConstraints: async (c) => assert.equal(c, opts.video),
          };
          await env.$("share").onclick();
          selected.onclick();
          await env.$("begin").onclick();
          assert.equal(opts.audio, false);
          assert.equal(opts.video.width.max, Math.round((size * 16) / 9));
          assert.equal(opts.video.height.max, size);
          assert.equal(opts.video.frameRate.max, fps);
          assert.equal(
            track.contentHint,
            priority === "game" ? "motion" : priority,
          );
          await env.configure({
            getParameters: () => ({ encodings: [{}] }),
            setParameters: async (p) => {
              sender = p;
            },
          });
          assert.equal(sender.encodings[0].maxFramerate, fps);
          assert.equal(sender.encodings[0].maxBitrate, mbps * 1e6);
          assert.equal(
            sender.degradationPreference,
            priority === "motion"
              ? "maintain-framerate"
              : "maintain-resolution",
          );
          tests++;
        }
  console.log(tests, "capture and encoder configurations passed");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

"use strict";
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
for (const sampleRate of [44100, 48000, 96000]) {
  let Guard;
  vm.runInNewContext(fs.readFileSync("app/voice-cutoff.js", "utf8"), {
    sampleRate,
    AudioWorkletProcessor: class {
      constructor() {
        this.events = [];
        this.port = { postMessage: (m) => this.events.push(m) };
      }
    },
    registerProcessor: (name, C) => {
      assert.equal(name, "voice-cutoff");
      Guard = C;
    },
  });
  const a = new Guard(),
    b = new Guard();
  function run(g, peak, limit = 75) {
    const input = [
      new Float32Array(128).fill(0.25),
      new Float32Array(128).fill(0.25),
    ];
    input[1][127] = peak;
    const out = input.map(() => new Float32Array(128));
    assert(g.process([input], [out], { limit: [limit] }));
    return out;
  }
  const silent = (out) => assert(out.every((c) => c.every((n) => n === 0)));
  assert.equal(run(a, 0.5)[0][0], 0.25);
  silent(run(a, -0.75));
  assert.equal(run(b, 0.5)[0][0], 0.25);
  for (let i = 0; i < 30; i++) silent(run(a, 0.5));
  silent(run(a, 1));
  for (let n = 0; n < sampleRate * 0.25; n += 128) silent(run(a, 0.5));
  const fade = run(a, 0.5);
  assert(fade[0][0] > 0 && fade[0][0] < fade[0][127]);
  assert.deepEqual(a.events, [true, false]);
  for (let i = 0; i < 9; i++) run(a, 0.5);
  assert.equal(run(a, 0.5)[0][0], 0.25);
  silent(run(a, 1));
  assert(run(a, 1, 0)[0][0] > 0);
  a.port.onmessage({ data: "stop" });
  assert.equal(a.process([[]], [[]], { limit: [75] }), false);
}
console.log(
  "First over-limit block, equality, negative peaks, stereo, peer isolation, hold reset, fade, bypass and teardown passed",
);

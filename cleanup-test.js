"use strict";
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
let Cleanup;
vm.runInNewContext(fs.readFileSync("app/voice-cleanup.js", "utf8"), {
  WebAssembly,
  Uint8Array,
  Float32Array,
  AudioWorkletProcessor: class {
    port = {};
  },
  registerProcessor: (name, C) => {
    assert.equal(name, "voice-cleanup");
    Cleanup = C;
  },
});
const module_ = new WebAssembly.Module(fs.readFileSync("app/rnnoise.wasm"));
const rate = 48000,
  delay = 1408;
const db = (n) => 20 * Math.log10(n + 1e-9);
let seed = 7;
const random = () => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed / 0x7fffffff) * 2 - 1;
};
// Vowels with a moving pitch and three formants, 350 ms on and 250 ms off.
const second = (n) => Math.round(n * rate);
const speaking = (i) => i % second(0.6) < second(0.35);
function speech(seconds) {
  const out = new Float32Array(second(seconds)),
    vowels = [
      [730, 1090, 2440],
      [270, 2290, 3010],
      [530, 1840, 2480],
      [570, 840, 2410],
    ];
  let phase = 0,
    state = [];
  for (let i = 0; i < out.length; i++) {
    const at = i % second(0.6),
      word = Math.floor(i / second(0.6));
    if (!at) state = [0, 0, 0].map(() => [0, 0]);
    if (!speaking(i)) continue;
    phase += (115 + 25 * Math.sin(i / 9000) + word * 3) / rate;
    let pulse = 0;
    if (phase >= 1) {
      phase -= 1;
      pulse = 1;
    }
    let y = 0;
    vowels[word % 4].forEach((f, k) => {
      const r = Math.exp((-Math.PI * (70 + 40 * k)) / rate),
        [a, b] = state[k],
        v =
          pulse + 2 * r * Math.cos((2 * Math.PI * f) / rate) * a - r * r * b;
      state[k] = [v, a];
      y += v * [1, 0.6, 0.3][k] * (1 - r);
    });
    const fade = Math.min(1, at / 1500, (second(0.35) - at) / 2500);
    out[i] = y * fade * 4;
  }
  return out;
}
const scaled = (x, level, part = () => true) => {
  const now = rms(x, part);
  return x.map((v) => (v * level) / now);
};
function rms(x, part = () => true, late = 0) {
  let sum = 0,
    n = 0;
  for (let i = second(1.2); i + late < x.length; i++)
    if (part(i)) {
      sum += x[i + late] ** 2;
      n++;
    }
  return Math.sqrt(sum / n);
}
const peak = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const step = (x, from, to) => {
  let most = 0;
  for (let i = from + 1; i < to; i++)
    most = Math.max(most, Math.abs(x[i] - x[i - 1]));
  return most;
};
const make = (o) =>
  new Cleanup({ processorOptions: { module: module_, ...o } });
function run(node, x, change = {}) {
  const y = new Float32Array(x.length),
    out = new Float32Array(128);
  for (let i = 0; i + 128 <= x.length; i += 128) {
    const block = i / 128;
    if (change[block]) node.port.onmessage({ data: change[block] });
    assert(node.process([[x.subarray(i, i + 128)]], [[out]]));
    y.set(out, i);
  }
  return y;
}
const off = { denoise: false, clicks: false, level: false },
  only = { ...off, denoise: true };
const quiet = (i) => {
  // Keep clear of word endings and the start of the next word.
  const at = i % second(0.6);
  return at > second(0.45) && at < second(0.58);
};
const voice = scaled(speech(6), 0.1, speaking);
const fan = new Float32Array(voice.length);
for (let i = 1; i < fan.length; i++) fan[i] = fan[i - 1] * 0.98 + random() * 0.2;
const hum = scaled(fan, 0.02);
const noisy = voice.map((v, i) => v + hum[i]);

assert.deepEqual(run(make(off), noisy), noisy.map((v) => v));

const clean = run(make(only), noisy);
const cut = db(rms(noisy, quiet)) - db(rms(clean, quiet, delay));
const kept = db(rms(clean, speaking, delay)) - db(rms(voice, speaking));
assert(cut > 25, "Noise only fell by " + cut);
assert(Math.abs(kept) < 2.5, "Speech changed by " + kept);

// Keys: noise bursts of a few milliseconds, only in the pauses.
const typing = voice.slice();
for (let i = second(0.5); i < typing.length; i += second(0.6))
  for (let k = 0; k < 700; k++)
    typing[i + k] += random() * 0.5 * Math.exp(-k / 110) * Math.min(1, k / 8);
const typed = run(make(only), typing),
  silenced = run(make({ ...only, clicks: true }), typing);
const keys = (i) => {
  const at = i % second(0.6);
  return at > second(0.495) && at < second(0.53);
};
const clickCut = db(rms(typing, keys)) - db(rms(silenced, keys, delay));
assert(clickCut > 40, "Clicks only fell by " + clickCut);
assert(rms(silenced, keys, delay) <= rms(typed, keys, delay));
const spoken =
  db(rms(silenced, speaking, delay)) - db(rms(typed, speaking, delay));
assert(Math.abs(spoken) < 0.5, "Click removal changed speech by " + spoken);

const levels = [];
for (const level of [0.03, 0.1, 0.25]) {
  const long = scaled(speech(12), level, speaking).map((v) =>
    Math.max(-1, Math.min(1, v)),
  );
  const even = run(make({ ...only, level: true }), long);
  assert(peak(even) < 0.7, "Peak " + peak(even));
  const late = (i) => i > second(9) && speaking(i);
  levels.push(db(rms(even, late, delay)));
}
assert(Math.max(...levels) - Math.min(...levels) < 5, levels.join());

// Switching while talking must not add a step larger than speech itself has.
const flips = { 700: only, 1100: off, 1500: { ...only, level: true, clicks: true } };
const live = run(make(off), voice, flips);
assert(step(live, 0, live.length) < step(voice, 0, voice.length) * 1.3);
assert.deepEqual(live.slice(0, 700 * 128), voice.slice(0, 700 * 128));

const hurt = make(only),
  bad = voice.slice();
bad[1000] = NaN;
bad[1001] = Infinity;
assert(run(hurt, bad).every(Number.isFinite));
const missing = new Float32Array(128);
assert(hurt.process([[]], [[missing]]));
assert.equal(peak(run(make(only), new Float32Array(rate))) < 1e-4, true);
hurt.port.onmessage({ data: "stop" });
assert.equal(hurt.process([[]], [[missing]]), false);
assert.throws(() => new Cleanup({ processorOptions: only }));
console.log(
  `Noise ${cut.toFixed(0)} dB down, speech within ${Math.abs(kept).toFixed(1)} dB, clicks ${clickCut.toFixed(0)} dB down, levels ${levels.map((n) => n.toFixed(1)).join(" / ")} dBFS, live switching, bad samples and teardown passed`,
);

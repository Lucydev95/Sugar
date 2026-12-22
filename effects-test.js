"use strict";
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { performance } = require("node:perf_hooks");
const source = fs.readFileSync("app/voice-effects.js", "utf8");
const ratios = { deep: 0.8, high: 1.3, chipmunk: 1.75, giant: 0.62 };
const ids = [...Object.keys(ratios), "robot", "radio", "cave", "alien"];
const block = 128;
function load(sampleRate) {
  let Effect;
  // Same realm as the test: node:vm globals are too slow to time real-time code.
  new Function(
    "sampleRate",
    "AudioWorkletProcessor",
    "registerProcessor",
    source,
  )(
    sampleRate,
    class {
      constructor() {
        this.port = {};
      }
    },
    (name, C) => {
      assert.equal(name, "voice-effect");
      Effect = C;
    },
  );
  return Effect;
}
const make = (Effect, effect) => new Effect({ processorOptions: { effect } });
const send = (p, data) => p.port.onmessage({ data });
function run(p, input, onBlock) {
  const output = new Float32Array(input.length);
  for (let i = 0; i + block <= input.length; i += block) {
    onBlock?.(i / block);
    const out = output.subarray(i, i + block);
    assert(p.process([[input.subarray(i, i + block)]], [[out]]));
  }
  return output;
}
const signal = (seconds, rate, fn) =>
  Float32Array.from(
    { length: Math.ceil((seconds * rate) / block) * block },
    (_, i) => fn(i / rate, i),
  );
const loudest = (a) => a.reduce((m, n) => Math.max(m, Math.abs(n)), 0);
const rms = (a) => Math.sqrt(a.reduce((s, n) => s + n * n, 0) / a.length);
const db = (n) => 20 * Math.log10(n);
const finite = (a, why) => assert(a.every(Number.isFinite), why);
function random(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 2147483648;
}
// A buzz with formant-like harmonics, scaled to a known peak
function voiced(hz, seconds, rate, peak) {
  const x = signal(seconds, rate, (t) => {
    let y = 0;
    for (let h = 1; h * hz < 4000; h++)
      y +=
        (Math.sin(2 * Math.PI * h * hz * t + h * h) *
          (1 + 2 * Math.exp(-(((h * hz - 700) / 250) ** 2)))) /
        h;
    return y;
  });
  const scale = peak / loudest(x);
  return x.map((n) => n * scale);
}
// Energy of one frequency in a Hann-windowed second
function energy(x, hz, rate) {
  let c = 0,
    s = 0;
  for (let i = 0; i < rate; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / rate),
      a = (2 * Math.PI * hz * i) / rate;
    c += x[i] * w * w * Math.cos(a);
    s += x[i] * w * w * Math.sin(a);
  }
  return ((c * c + s * s) * 2) / (0.375 * rate);
}
function fundamental(x, near, rate) {
  let best = 0,
    top = -1;
  const total = (hz) =>
    energy(x, hz, rate) + energy(x, hz * 2, rate) + energy(x, hz * 3, rate);
  for (const [span, step] of [
    [0.06, 0.004],
    [0.004, 0.0005],
  ]) {
    const middle = best || near;
    for (let k = -span; k <= span + 1e-9; k += step) {
      const e = total(middle * (1 + k));
      if (e > top) {
        top = e;
        best = middle * (1 + k);
      }
    }
  }
  return best;
}
// Share of the energy that is not on the expected harmonics
function dirt(x, hz, last, rate) {
  let all = 0,
    kept = 0;
  for (let i = 0; i < rate; i++)
    all += (x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / rate))) ** 2;
  for (let h = 1; h <= last; h++) kept += energy(x, hz * h, rate);
  return 10 * Math.log10(Math.max(1e-9, (all - kept) / all));
}
function twoTap(x, ratio, rate) {
  const span = rate * 0.03;
  let phase = 0;
  return x.map((_, i) => {
    phase = (phase + (1 - ratio) / span + 1) % 1;
    let y = 0;
    for (const p of [phase, (phase + 0.5) % 1])
      y += (x[Math.round(i - p * span)] ?? 0) * (1 - Math.abs(2 * p - 1));
    return y;
  });
}
for (const rate of [44100, 48000]) {
  const Effect = load(rate);
  const noise = random(7);

  // Bypass, unknown ids and missing input
  const mixed = signal(0.5, rate, (t) => noise() * 0.9 + Math.sin(t) * 1e-3);
  for (const id of ["none", undefined, "nope", "constructor", null, 3])
    assert.deepEqual(run(make(Effect, id), mixed), mixed);
  assert.deepEqual(run(new Effect(), mixed), mixed);
  const lost = make(Effect, "deep");
  send(lost, { effect: "__proto__" });
  const back = run(lost, mixed);
  assert.deepEqual(back.subarray(rate * 0.1), mixed.subarray(rate * 0.1));
  for (const id of ["none", ...ids]) {
    const p = make(Effect, id),
      out = new Float32Array(block);
    for (const input of [[], [new Float32Array(block)]])
      for (let i = 0; i < 40; i++) assert(p.process([input], [[out]]));
    assert.equal(loudest(out), 0, id + " makes noise in silence");
    send(p, "stop");
    assert.equal(p.process([[out]], [[out]]), false);
  }

  // Pitch, purity against a plain two-tap shifter, and level
  let worstPitch = 0,
    worstDirt = -99;
  for (const [id, ratio] of Object.entries(ratios))
    for (const hz of [82, 121, 207, 318]) {
      const x = voiced(hz, 2.5, rate, 0.4),
        y = run(make(Effect, id), x).subarray(rate * 1.2),
        want = hz * ratio,
        cents = 1200 * Math.log2(fundamental(y, want, rate) / want),
        last = Math.floor(4000 / hz),
        mess = dirt(y, want, last, rate),
        plain = dirt(
          twoTap(x, ratio, rate).subarray(rate * 1.2),
          want,
          last,
          rate,
        );
      assert(Math.abs(cents) < 5, `${id} ${hz} Hz is ${cents} cents off`);
      assert(mess < -35 && mess < plain - 15, `${id} ${hz}: ${mess} ${plain}`);
      worstPitch = Math.max(worstPitch, Math.abs(cents));
      worstDirt = Math.max(worstDirt, mess);
    }

  let worstLevel = 0;
  const late = {},
    decay = {},
    cost = {};
  for (const id of ids) {
    for (const hz of [95, 180, 260]) {
      const x = voiced(hz, 3, rate, 0.4),
        y = run(make(Effect, id), x),
        off = db(rms(y.subarray(rate)) / rms(x.subarray(rate)));
      assert(Math.abs(off) < 1.5, `${id} ${hz} Hz is ${off} dB off`);
      worstLevel = Math.max(worstLevel, Math.abs(off));
    }

    // Output peaks: steady, noisy, clicky and bursty input just below 0.7
    const next = random(3);
    for (const [name, x] of Object.entries({
      voice: voiced(110, 2, rate, 0.69),
      sine: signal(2, rate, (t) => 0.69 * Math.sin(2 * Math.PI * 440 * t)),
      low: signal(1, rate, (t) => 0.69 * Math.sin(2 * Math.PI * 30 * t)),
      noise: signal(1, rate, () => 0.69 * next()),
      square: signal(2, rate, (t) => ((t * 150) % 1 < 0.5 ? 0.69 : -0.69)),
      clicks: signal(1, rate, (_, i) => (i % 900 ? 0 : 0.69)),
      bursts: signal(2, rate, (t) =>
        t % 0.3 < 0.1 ? 0.69 * next() : 0.001 * next(),
      ),
      offset: signal(1, rate, () => 0.69),
    })) {
      const y = run(make(Effect, id), x);
      finite(y, id + name);
      assert(loudest(y) < 0.75, `${id} ${name} reached ${loudest(y)}`);
    }
    const y = run(
      make(Effect, id),
      signal(1, rate, () => 4 * next()),
    );
    finite(y);
    assert(loudest(y) <= 1);

    // Delay: when bursts are first and last heard, at many buffer positions
    const p = make(Effect, id),
      gap = id === "cave" ? 1.5 : 0.25,
      length = 0.1,
      period = Math.round((length + gap) * rate) + 37,
      burst = signal(5, rate, (_, i) =>
        i % period < length * rate ? 0.4 * next() : 0,
      ),
      heard = run(p, burst);
    let latest = 0;
    for (let at = period; at + period < heard.length; at += period) {
      let first = 0,
        last = 0;
      for (let i = 0; i < period - 1; i++)
        if (Math.abs(heard[at + i]) > 0.04) {
          first ||= i;
          last = i;
        }
      latest = Math.max(latest, first / rate);
      if (id !== "cave") latest = Math.max(latest, last / rate - length);
    }
    late[id] = Math.round(latest * 1000);
    assert(latest < 0.04, `${id} is ${latest * 1000} ms late`);

    // Tail: cave rings for about a second, the rest stop at once. All are exactly silent soon after
    const q = make(Effect, id);
    run(q, voiced(150, 1, rate, 0.5));
    const tail = run(
      q,
      new Float32Array(block * Math.ceil((rate * 4) / block)),
    );
    let end = tail.length;
    while (end && Math.abs(tail[end - 1]) < 5e-4) end--;
    decay[id] = Math.round((end / rate) * 1000);
    assert(
      end / rate < (id === "cave" ? 1.5 : 0.15),
      `${id} tail ${end / rate}`,
    );
    assert.equal(loudest(tail.subarray(rate * 3)), 0);
    const again = run(q, voiced(150, 1, rate, 0.5));
    assert(rms(again) > 0.03, id + " did not wake up");

    // Vanishing input must not slow the math down (denormals).
    const speed = make(Effect, id),
      times = [];
    run(speed, voiced(130, 2, rate, 0.4));
    const fading = signal(4, rate, (t) =>
      t < 2
        ? 0.3 * Math.sin(800 * t)
        : 1e-5 * Math.exp((2 - t) * 300) * Math.sin(800 * t),
    );
    let began = 0;
    run(speed, fading, (i) => {
      const now = performance.now();
      if (i) times.push(now - began);
      began = now;
    });
    const half = times.length >> 1,
      median = (a) => a.sort((m, n) => m - n)[a.length >> 1] * 1000;
    const loud = median(times.slice(0, half)),
      faint = median(times.slice(half));
    cost[id] = Math.round(loud);
    // A quantum lasts about 2700 us.
    assert(loud < 700 && faint < loud * 4 + 50, `${id} ${loud} ${faint} us`);
  }

  // Live switching between every pair, on a tone where a click would show
  const all = ["none", ...ids],
    tone = signal(1.2, rate, (t) => 0.3 * Math.sin(2 * Math.PI * 200 * t));
  const jump = (a) => {
    let m = 0;
    for (let i = 1; i < a.length; i++)
      m = Math.max(m, Math.abs(a[i] - a[i - 1]));
    return m;
  };
  const usual = Object.fromEntries(
    all.map((id) => [id, jump(run(make(Effect, id), tone).subarray(rate / 5))]),
  );
  let worstJump = 0;
  for (const from of all)
    for (const to of all) {
      if (from === to) continue;
      const p = make(Effect, from),
        y = run(p, tone, (i) => i === 150 && send(p, { effect: to })),
        ratio = jump(y.subarray(rate / 5)) / Math.max(usual[from], usual[to]);
      worstJump = Math.max(worstJump, ratio);
      assert(ratio < 1.35, `${from} to ${to} jumps ${ratio}`);
      if (to === "none")
        assert.deepEqual(y.subarray(rate / 2), tone.subarray(rate / 2));
    }
  // Rapid changes end on the last choice, and repeats leave the sound alone.
  const p = make(Effect, "none");
  const quick = run(p, tone, (i) => {
    if (i < 100) send(p, { effect: all[i % all.length] });
    if (i === 100) send(p, { effect: "none" });
  });
  finite(quick);
  assert.deepEqual(quick.subarray(rate * 0.6), tone.subarray(rate * 0.6));
  const steady = make(Effect, "alien");
  assert.deepEqual(
    run(steady, tone, () => send(steady, { effect: "alien" })),
    run(make(Effect, "alien"), tone),
  );
  console.log(
    rate,
    `pitch within ${Math.max(1, Math.ceil(worstPitch))} cent, artifacts ${worstDirt.toFixed(0)} dB, level within ${worstLevel.toFixed(2)} dB, switch step ${worstJump.toFixed(2)}x\n`,
    "delay ms",
    late,
    "\n tail ms",
    decay,
    "\n median us per quantum",
    cost,
  );
}
console.log(
  "Effect pitch, level, delay, bounds, tails, switching, bypass and teardown passed",
);

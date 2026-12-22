"use strict";
// RNNoise works on 10 ms frames of 48 kHz audio in the 16-bit range.
const FRAME = 480;
// With 128-sample blocks, this is the least queued audio that never runs dry.
const QUEUED = 448;
// RNNoise returns each frame 20 ms late. The click detector lines up with that.
const LATE = 2;
const PART = 48;
const PARTS = FRAME / PART;
const dB = (n) => 10 ** (n / 20);

function openRnnoise(module) {
  let memory;
  const env = {
    __assert_fail() {
      throw Error("RNNoise assertion");
    },
    emscripten_memcpy_big: (to, from, size) =>
      new Uint8Array(memory.buffer).copyWithin(to, from, from + size),
    emscripten_resize_heap(size) {
      try {
        memory.grow(Math.ceil((size - memory.buffer.byteLength) / 65536));
        return 1;
      } catch {
        return 0;
      }
    },
  };
  const { exports } = new WebAssembly.Instance(module, {
    env,
    wasi_snapshot_preview1: { fd_write: () => 0 },
  });
  memory = exports.memory;
  exports.emscripten_stack_init?.();
  exports.__wasm_call_ctors();
  const state = exports.rnnoise_create(0),
    at = exports.malloc(FRAME * 4);
  if (!state || !at) throw Error("RNNoise memory");
  let view = new Float32Array(memory.buffer, at, FRAME);
  return (frame) => {
    if (view.buffer !== memory.buffer)
      view = new Float32Array(memory.buffer, at, FRAME);
    for (let i = 0; i < FRAME; i++) view[i] = frame[i] * 32768;
    const voice = exports.rnnoise_process_frame(state, at, at);
    for (let i = 0; i < FRAME; i++) frame[i] = view[i] / 32768;
    return voice;
  };
}

// Finds key and mouse clicks in the raw mic: a sudden burst of high frequencies
// that is over within a few milliseconds. Speech rises slower or lasts longer.
class ClickFinder {
  constructor() {
    this.history = new Float32Array(PARTS * (LATE + 2));
    this.last = this.floor = 0;
  }
  push(frame) {
    this.history.copyWithin(0, PARTS);
    for (let part = 0; part < PARTS; part++) {
      let energy = 0;
      for (let i = part * PART; i < (part + 1) * PART; i++) {
        const edge = frame[i] - this.last;
        this.last = frame[i];
        energy += edge * edge;
      }
      this.history[this.history.length - PARTS + part] = energy / PART;
    }
  }
  // Checks the frame that RNNoise is returning now.
  found() {
    const h = this.history;
    let peak = 0,
      at = 0;
    for (let i = PARTS / 2; i < PARTS * 2; i++)
      if (h[i] > peak) {
        peak = h[i];
        at = i;
      }
    let before = 0,
      after = 0;
    for (let i = 1; i <= 3; i++) before = Math.max(before, h[at - 1 - i] || 0);
    const from = Math.min(at + 12, h.length - 4);
    for (let i = 0; i < 4; i++) after = Math.max(after, h[from + i]);
    return peak > 1e-7 && peak > before * 10 && peak > after * 10;
  }
}

// Brings speech to about -20 dBFS. Gain only moves while someone is speaking,
// so pauses never get louder.
class Leveler {
  gain = 1;
  power = 0;
  heard = 0;
  adjust(frame, voice) {
    let energy = 0;
    for (let i = 0; i < FRAME; i++) energy += frame[i] * frame[i];
    energy /= FRAME;
    if (voice < 0.8 || energy < 1e-6) return;
    // Start from a quick estimate, then follow the speaker slowly.
    this.heard = Math.min(this.heard + 1, 100);
    const louder = energy > this.power * 4;
    this.power +=
      (energy - this.power) / Math.min(this.heard, louder ? 25 : 100);
    if (this.heard < 10) return;
    const wanted = Math.min(
      dB(18),
      Math.max(dB(-12), dB(-20) / Math.sqrt(this.power)),
    );
    this.gain =
      wanted > this.gain
        ? Math.min(wanted, this.gain * dB(this.heard < 100 ? 0.12 : 0.04))
        : Math.max(wanted, this.gain * dB(-0.3));
  }
}

class VoiceCleanup extends AudioWorkletProcessor {
  constructor({ processorOptions: o }) {
    super();
    this.port.onmessage = ({ data }) => {
      if (data === "stop") this.retired = true;
      else this.set(data);
    };
    this.module = o.module;
    this.frame = new Float32Array(FRAME);
    this.filled = 0;
    this.queue = new Float32Array(FRAME * 3);
    this.queued = QUEUED;
    this.limits = new Float32Array(PARTS + 1).fill(1);
    this.clicks = new ClickFinder();
    this.leveler = new Leveler();
    this.duck = this.lastGain = 1;
    this.hold = this.warm = this.idle = 0;
    this.set(o);
    // Nothing to fade from on a new mic, but RNNoise still needs its warm-up.
    this.wet = this.options.denoise ? 1 : 0;
  }
  set({ denoise, clicks, level }) {
    this.options = { denoise, clicks, level };
    if (denoise) this.rnnoise ??= openRnnoise(this.module);
  }
  clean() {
    const { frame, options, leveler, limits } = this;
    // A muted mic is all zeros. Let RNNoise rest once it has faded out.
    this.idle = frame.some(Boolean) ? 0 : this.idle + 1;
    if (this.idle > 50) return;
    this.clicks.push(frame);
    const voice = this.rnnoise(frame);
    if (options.clicks && voice < 0.6 && this.clicks.found()) this.hold = 4;
    else if (this.hold) this.hold--;
    // A confident voice always wins over a click.
    const duck = this.hold && voice < 0.85 ? 0.06 : 1;
    const from = this.duck;
    this.duck = duck;
    if (options.level) leveler.adjust(frame, voice);
    else leveler.gain += (1 - leveler.gain) * 0.1;
    const gain = leveler.gain,
      before = this.lastGain;
    this.lastGain = gain;
    // Duck at once, recover over the frame.
    for (let i = 0; i < FRAME; i++) {
      const t = i / FRAME,
        ducking = duck < from ? Math.min(1, t * 10) : t;
      frame[i] *=
        (before + (gain - before) * t) * (from + (duck - from) * ducking);
    }
    if (options.level) this.limit(frame, limits);
  }
  // Holds peaks below 0.7, under the loud mic cutoff that follows.
  limit(frame, limits) {
    limits[0] = limits[PARTS];
    let next = 1;
    for (let part = PARTS - 1; part >= 0; part--) {
      let peak = 0;
      for (let i = part * PART; i < (part + 1) * PART; i++)
        peak = Math.max(peak, Math.abs(frame[i]));
      const own = Math.min(1, 0.6 / (peak || 1));
      limits[part + 1] = Math.min(own, next);
      next = own;
    }
    for (let part = 0; part < PARTS; part++) {
      const from = limits[part],
        // Recover slowly, about 60 ms from full reduction.
        to = (limits[part + 1] = Math.min(limits[part + 1], from + 0.016));
      for (let i = 0; i < PART; i++) {
        const at = part * PART + i,
          x = frame[at] * (from + ((to - from) * i) / PART),
          over = Math.abs(x) - 0.6;
        frame[at] =
          over > 0 ? Math.sign(x) * (0.6 + 0.09 * Math.tanh(over / 0.09)) : x;
      }
    }
  }
  process([input], [output]) {
    if (this.retired) return false;
    const inp = input[0],
      out = output[0],
      { frame, queue } = this,
      on = this.options.denoise;
    if (!on && !this.wet) {
      // Untouched and without delay.
      if (inp) out.set(inp);
      this.warm = 0;
      return true;
    }
    for (let i = 0; i < out.length; i++) {
      const x = inp ? inp[i] : 0;
      // One bad sample would stay in RNNoise's memory for good.
      frame[this.filled++] = Number.isFinite(x) ? x : 0;
      if (this.filled === FRAME) {
        this.clean();
        queue.set(frame, this.queued);
        this.queued += FRAME;
        this.filled = 0;
        this.warm++;
      }
    }
    // Let RNNoise settle before fading over to it.
    const step = (on ? (this.warm > 6 ? 1 : 0) : -1) / 960;
    for (let i = 0; i < out.length; i++) {
      this.wet = Math.max(0, Math.min(1, this.wet + step));
      out[i] =
        this.wet === 1
          ? queue[i]
          : queue[i] * this.wet + (inp ? inp[i] : 0) * (1 - this.wet);
    }
    queue.copyWithin(0, out.length, this.queued);
    this.queued -= out.length;
    return true;
  }
}
registerProcessor("voice-cleanup", VoiceCleanup);

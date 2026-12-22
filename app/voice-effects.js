"use strict";
// Voice changer. Pitch effects read a short delay line at another speed. When
// the read point runs out of room it jumps by the lag that best matches the
// waveform (whole pitch periods on voiced speech) and crossfades, so timing is
// kept and splices stay in phase.
const TINY = 1e-15;
const flush = (n) => (n < TINY && n > -TINY ? 0 : n);

class Biquad {
  constructor(type, hz, q) {
    const w = (2 * Math.PI * Math.min(hz, sampleRate * 0.45)) / sampleRate,
      cos = Math.cos(w),
      alpha = Math.sin(w) / (2 * q),
      a0 = 1 + alpha,
      edge = type === "low" ? 1 - cos : 1 + cos;
    this.b0 = (type === "band" ? alpha : edge / 2) / a0;
    this.b1 =
      type === "band" ? 0 : type === "low" ? edge / a0 : (0 - edge) / a0;
    this.b2 = type === "band" ? -this.b0 : this.b0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
    this.s1 = 0;
    this.s2 = 0;
  }
  run(x) {
    const y = this.b0 * x + this.s1;
    this.s1 = flush(this.b1 * x - this.a1 * y + this.s2);
    this.s2 = flush(this.b2 * x - this.a2 * y);
    return y;
  }
}
// Fourth-order Butterworth
const steep = (type, hz) => [
  new Biquad(type, hz, 0.541),
  new Biquad(type, hz, 1.307),
];

class Shifter {
  constructor(ratio, { wobble = 0, tremolo = 0 } = {}) {
    const ms = sampleRate / 1000,
      top = ratio * (1 + wobble);
    this.ratio = ratio;
    this.wobble = wobble;
    this.tremolo = tremolo;
    this.time = 0;
    this.fade = Math.round(6 * ms);
    this.ahead = Math.ceil(top * this.fade);
    this.behind = Math.round(5 * ms);
    this.near = this.ahead + 4;
    this.shortest = Math.round(5 * ms);
    this.longest = Math.round(17 * ms);
    this.far = this.near + this.longest;
    // Only the up shifts can alias
    this.filter = top > 1 ? steep("low", (sampleRate * 0.43) / top) : null;
    let size = 1024;
    while (size < 60 * ms) size *= 2;
    this.ring = new Float32Array(size);
    this.mask = size - 1;
    this.step = Math.max(1, Math.round(sampleRate / 12000));
    this.coarse = new Float32Array(size);
    this.sum = 0;
    this.phase = 0;
    this.write = size * this.step;
    this.delay = (this.near + this.far) / 2;
    this.other = 0;
    this.left = 0;
    this.match = 0;
    this.latency = this.delay;
  }
  read(delay) {
    const at = this.write - 1 - delay,
      whole = Math.floor(at),
      t = at - whole,
      { ring, mask } = this,
      a = ring[(whole - 1) & mask],
      b = ring[whole & mask],
      c = ring[(whole + 1) & mask],
      d = ring[(whole + 2) & mask];
    return (
      b +
      0.5 *
        t *
        (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
    );
  }
  similarity(data, from, to, lag) {
    const { mask } = this;
    let both = 0,
      one = 0,
      two = 0;
    for (let i = from; i < to; i++) {
      const x = data[i & mask],
        y = data[(i + lag) & mask];
      both += x * y;
      one += x * x;
      two += y * y;
    }
    return both / Math.sqrt(one * two + 1e-18);
  }
  splice(direction) {
    const { step, coarse, ring } = this,
      at = Math.floor(this.write - 1 - this.delay),
      from = at - this.behind,
      to = at + this.ahead,
      last = Math.floor(this.longest / step);
    let best = last,
      score = -Infinity;
    // Slightly prefer long jumps: equal matches then need fewer splices.
    for (let lag = Math.ceil(this.shortest / step); lag <= last; lag++) {
      const value =
        this.similarity(
          coarse,
          Math.ceil(from / step),
          Math.floor(to / step),
          lag * direction,
        ) +
        (0.03 * lag) / last;
      if (value > score) {
        score = value;
        best = lag;
      }
    }
    const lowest = Math.max(this.shortest, (best - 1) * step),
      highest = Math.min(this.longest, (best + 1) * step);
    let lag = lowest,
      top = -Infinity,
      before = 0,
      after = 0,
      previous = 0;
    for (let l = lowest; l <= highest; l++) {
      const value = this.similarity(ring, from, to, l * direction);
      if (value > top) {
        top = value;
        lag = l;
        before = previous;
        after = 0;
      } else if (l === lag + 1) after = value;
      previous = value;
    }
    this.match = Math.max(0, top);
    const curve = before - 2 * top + after;
    if (lag > lowest && lag < highest && curve < -1e-12)
      lag += (0.5 * (before - after)) / curve;
    this.other = this.delay - lag * direction;
    this.left = this.fade;
  }
  run(input, output, n) {
    const { ring, coarse, mask, step, filter, fade } = this;
    for (let i = 0; i < n; i++) {
      let x = input[i];
      if (filter) x = filter[1].run(filter[0].run(x));
      ring[this.write & mask] = flush(x);
      this.sum += x;
      if (++this.phase === step) {
        coarse[Math.floor(this.write / step) & mask] = flush(this.sum / step);
        this.sum = this.phase = 0;
      }
      this.write++;
      let ratio = this.ratio;
      if (this.wobble) {
        this.time += 1 / sampleRate;
        if (this.time >= 1) this.time -= 1;
        ratio *= 1 + this.wobble * Math.sin(2 * Math.PI * 6 * this.time);
      }
      const drift = 1 - ratio;
      this.delay += drift;
      if (!this.left) {
        if (ratio > 1 && this.delay <= this.near) this.splice(-1);
        else if (ratio < 1 && this.delay >= this.far) this.splice(1);
      } else this.other += drift;
      let y = this.read(this.delay);
      if (this.left) {
        const mix =
          0.5 - 0.5 * Math.cos((Math.PI * (fade - --this.left)) / fade);
        // Constant power for any similarity between the two takes
        y =
          (y * (1 - mix) + this.read(this.other) * mix) /
          Math.sqrt(1 - 2 * mix * (1 - mix) * (1 - this.match));
        if (!this.left) this.delay = this.other;
      }
      if (this.tremolo)
        y *=
          1 -
          this.tremolo +
          this.tremolo * Math.sin(2 * Math.PI * 58 * this.time);
      output[i] = y;
    }
  }
}

// Channel vocoder: the voice's band levels shape a steady 110 Hz buzz
class Robot {
  constructor() {
    const count = 22,
      spread = 60 ** (1 / (count - 1)),
      q = 1.3 / (Math.sqrt(spread) - 1 / Math.sqrt(spread));
    this.latency = 0;
    this.phase = 0;
    this.seed = 1;
    this.follow = 1 - Math.exp(-1 / (sampleRate * 0.006));
    this.settle = 1 - Math.exp(-1 / (sampleRate * 0.03));
    this.bands = Array.from({ length: count }, (_, i) => {
      const hz = 130 * spread ** i;
      return {
        one: new Biquad("band", hz, q),
        two: new Biquad("band", hz, q),
        tone: new Biquad("band", hz, q),
        level: 0,
        carrier: 0.1,
      };
    });
  }
  run(input, output, n) {
    const { bands, follow, settle } = this,
      step = 110 / sampleRate;
    output.fill(0);
    for (let i = 0; i < n; i++) {
      this.phase += step;
      if (this.phase >= 1) this.phase -= 1;
      this.seed = (Math.imul(this.seed, 1664525) + 1013904223) | 0;
      const p = this.phase;
      let saw = 2 * p - 1;
      // Band-limited step
      if (p < step) saw -= 2 * (p / step) - (p / step) ** 2 - 1;
      else if (p > 1 - step) {
        const t = (p - 1) / step;
        saw -= t * t + 2 * t + 1;
      }
      const buzz = saw + (this.seed / 2147483648) * 0.12,
        x = input[i];
      let y = 0;
      for (let b = 0; b < bands.length; b++) {
        const band = bands[b],
          voice = band.two.run(band.one.run(x)),
          tone = band.tone.run(buzz);
        band.level = flush(
          band.level + (Math.abs(voice) - band.level) * follow,
        );
        band.carrier += (Math.abs(tone) - band.carrier) * settle;
        // Alternating polarity keeps neighboring bands from piling up in peaks.
        y += ((b & 1 ? -tone : tone) * band.level) / (band.carrier + 1e-4);
      }
      output[i] = y;
    }
  }
}

class Radio {
  constructor() {
    this.latency = 0;
    this.filters = [...steep("high", 380), new Biquad("low", 2900, 0.9)];
    this.after = steep("low", 3200);
  }
  run(input, output, n) {
    const [a, b, c] = this.filters,
      [d, e] = this.after;
    for (let i = 0; i < n; i++)
      output[i] = e.run(
        d.run(Math.tanh(5 * c.run(b.run(a.run(input[i])))) / 5),
      );
  }
}

class Cave {
  constructor() {
    this.latency = 0;
    this.damping = 1 - Math.exp((-2 * Math.PI * 3800) / sampleRate);
    this.lines = [31.7, 38.3, 45.1, 53.9].map((ms) => ({
      data: new Float32Array(Math.round((ms * sampleRate) / 1000)),
      at: 0,
      low: 0,
      // 60 dB down after 1.1 seconds
      keep: 10 ** ((-3 * ms) / 1100),
    }));
  }
  run(input, output, n) {
    const { lines, damping } = this,
      [a, b, c, d] = lines;
    for (let i = 0; i < n; i++) {
      for (let l = 0; l < 4; l++) {
        const line = lines[l];
        line.low = flush(
          line.low + (line.data[line.at] * line.keep - line.low) * damping,
        );
      }
      const x = input[i] * 0.5,
        half = (a.low + b.low + c.low + d.low) * 0.5;
      for (let l = 0; l < 4; l++) {
        const line = lines[l];
        // Householder mixing is lossless, so only `keep` sets the decay.
        line.data[line.at] = flush(x + line.low - half);
        if (++line.at === line.data.length) line.at = 0;
      }
      output[i] = input[i] + 0.55 * (a.low - b.low + c.low - d.low);
    }
  }
}

const effects = new Map([
  ["deep", () => new Shifter(0.8)],
  ["high", () => new Shifter(1.3)],
  ["chipmunk", () => new Shifter(1.75)],
  ["giant", () => new Shifter(0.62)],
  ["robot", () => new Robot()],
  ["radio", () => new Radio()],
  ["cave", () => new Cave()],
  ["alien", () => new Shifter(1.35, { wobble: 0.09, tremolo: 0.45 })],
]);

// Runs one effect and matches its average level to the voice it came from
class Voice {
  constructor(id) {
    this.id = id;
    this.effect = effects.get(id)?.();
    this.out = new Float32Array(128);
    this.powers = new Float64Array(64);
    this.block = 0;
    this.before = this.after = 1e-4;
    this.gain = 1;
    this.quiet = 0;
  }
  run(input, n, peak) {
    if (!this.effect) return input;
    if (this.out.length < n) this.out = new Float32Array(n);
    const { out, powers } = this;
    this.quiet = peak < 1e-6 ? this.quiet + n : 0;
    // Any tail is long gone, so rest until there is sound again.
    if (this.quiet > sampleRate * 2.5) {
      out.fill(0);
      return out;
    }
    this.effect.run(input, out, n);
    let before = 0,
      after = 0;
    for (let i = 0; i < n; i++) {
      before += input[i] * input[i];
      after += out[i] * out[i];
    }
    powers[this.block & 63] = before / n;
    // Compare with the input that this output was made from.
    before = powers[(this.block++ - Math.round(this.effect.latency / n)) & 63];
    if (before > 1e-8) {
      const speed = 1 - Math.exp(-n / (sampleRate * 0.4));
      this.before += (before - this.before) * speed;
      this.after += (after / n - this.after) * speed;
    }
    const target = Math.min(
        3,
        Math.max(0.33, Math.sqrt(this.before / (this.after + 1e-12))),
      ),
      step = (target - this.gain) / n;
    for (let i = 0; i < n; i++) out[i] *= this.gain += step;
    return out;
  }
}

const known = (id) => (effects.has(id) ? id : "none");
class VoiceEffect extends AudioWorkletProcessor {
  constructor({ processorOptions } = {}) {
    super();
    this.voice = new Voice(known(processorOptions?.effect));
    this.wanted = this.voice.id;
    this.next = null;
    this.age = 0;
    this.loudest = 0;
    this.empty = new Float32Array(128);
    // A new effect first fills its buffers unheard, then fades in.
    this.warm = Math.round(sampleRate * 0.045);
    this.fade = Math.round(sampleRate * 0.02);
    this.port.onmessage = ({ data }) => {
      if (data === "stop") this.retired = true;
      else {
        this.wanted = known(data?.effect);
        this.prepare();
      }
    };
  }
  prepare() {
    if (this.next || this.wanted === this.voice.id) return;
    this.next = new Voice(this.wanted);
    this.age = this.next.effect ? 0 : this.warm;
  }
  process([input], [output]) {
    if (this.retired) return false;
    const out = output[0],
      n = out.length;
    if (!this.next && !this.voice.effect) {
      if (input[0]) out.set(input[0]);
      return true;
    }
    if (this.empty.length < n) this.empty = new Float32Array(n);
    const source = input[0] ?? this.empty;
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(source[i]));
    this.loudest = Math.max(
      peak,
      this.loudest * Math.exp(-n / (sampleRate * 0.5)),
    );
    // Effects never push a normal voice over the default 75% voice cutoff, but
    // input that is too loud stays loud enough to trigger it.
    const ceiling = Math.min(1, Math.max(0.74, this.loudest * 1.05)),
      a = this.shape(this.voice, source, n, peak, ceiling);
    if (!this.next) {
      out.set(a);
      return true;
    }
    const b = this.shape(this.next, source, n, peak, ceiling);
    for (let i = 0; i < n; i++) {
      const mix = Math.min(
        1,
        Math.max(0, (this.age++ - this.warm) / this.fade),
      );
      out[i] = a[i] + (b[i] - a[i]) * mix;
    }
    if (this.age >= this.warm + this.fade) {
      this.voice = this.next;
      this.next = null;
      this.prepare();
    }
    return true;
  }
  shape(voice, source, n, peak, ceiling) {
    const out = voice.run(source, n, peak);
    if (!voice.effect) return out;
    const knee = ceiling * 0.8,
      room = ceiling - knee;
    for (let i = 0; i < n; i++) {
      const size = Math.abs(out[i]);
      if (size > knee)
        out[i] =
          Math.sign(out[i]) * (knee + room * Math.tanh((size - knee) / room));
    }
    return out;
  }
}
registerProcessor("voice-effect", VoiceEffect);

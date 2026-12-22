"use strict";
// Keeps equalized and spatial voices under a ceiling. Holds back one render
// quantum so the gain is already down when a peak arrives. Both channels share
// the gain, and audio below the ceiling is only delayed, never altered.
class VoiceLimiter extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: "ceiling",
        defaultValue: 1,
        minValue: 0.01,
        maxValue: 1,
        automationRate: "k-rate",
      },
    ];
  }
  constructor() {
    super();
    this.port.onmessage = () => {
      this.retired = true;
    };
  }
  held = [new Float32Array(128), new Float32Array(128)];
  heldPeak = 0;
  gain = 1;
  hold = 0;
  process([input], [output], { ceiling }) {
    if (this.retired) return false;
    const size = output[0].length;
    if (this.held[0].length !== size)
      this.held = [new Float32Array(size), new Float32Array(size)];
    let peak = 0;
    for (const channel of input)
      for (let i = 0; i < size; i++)
        peak = Math.max(peak, Math.abs(channel[i]));
    const need = Math.min(1, ceiling[0] / Math.max(peak, this.heldPeak, 1e-9));
    const start = this.gain;
    let end = Math.min(start, need);
    // Wait out a few cycles of a low voice before letting the gain recover.
    if (need < 1 && need <= start * 1.02) this.hold = sampleRate * 0.025;
    else if (this.hold > 0) this.hold -= size;
    else end = Math.min(need, start * 2 ** (size / (sampleRate * 0.15)));
    const step = (end - start) / size;
    for (let c = 0; c < output.length; c++) {
      const held = this.held[c];
      for (let i = 0; i < size; i++)
        output[c][i] = held[i] * (start + step * (i + 1));
      if (input[c]) held.set(input[c]);
      else held.fill(0);
    }
    this.gain = end;
    this.heldPeak = peak;
    return true;
  }
}
registerProcessor("voice-limiter", VoiceLimiter);

"use strict";
// Inspect the entire render quantum before forwarding any samples. A spike
// suppresses both channels, including the first over-limit sample.
class VoiceCutoff extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: "limit",
        defaultValue: 75,
        minValue: 0,
        maxValue: 100,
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
  remaining = 0;
  gain = 1;
  process([input], [output], { limit }) {
    if (this.retired) return false;
    const ceiling = limit[0] / 100;
    let peak = 0;
    for (const channel of input)
      for (let i = 0; i < channel.length; i++)
        peak = Math.max(peak, Math.abs(channel[i]));
    const hit = ceiling > 0 && peak >= ceiling;
    const wasBlocked = this.remaining > 0;
    if (!ceiling) this.remaining = 0;
    else if (hit) this.remaining = Math.ceil(sampleRate * 0.25);
    else this.remaining = Math.max(0, this.remaining - output[0].length);
    const blocked = this.remaining > 0;
    if (wasBlocked !== blocked) this.port.postMessage(blocked);
    // Worklet outputs are pre-cleared to silence by Web Audio.
    if (blocked || (wasBlocked && ceiling)) {
      this.gain = 0;
      return true;
    }
    for (let i = 0; i < output[0].length; i++) {
      this.gain = Math.min(1, this.gain + 1 / (sampleRate * 0.01));
      for (let c = 0; c < output.length; c++)
        output[c][i] = (input[c]?.[i] ?? 0) * this.gain;
    }
    return true;
  }
}
registerProcessor("voice-cutoff", VoiceCutoff);

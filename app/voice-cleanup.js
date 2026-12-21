"use strict";
class VoiceCleanup extends AudioWorkletProcessor {
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      if (data === "stop") this.retired = true;
    };
  }
  process([input], [output]) {
    if (this.retired) return false;
    if (input[0]) output[0].set(input[0]);
    return true;
  }
}
registerProcessor("voice-cleanup", VoiceCleanup);

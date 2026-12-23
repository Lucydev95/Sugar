"use strict";
// Outgoing microphone path, shared by calls and the local mic test:
// source > cleanup (RNNoise, clicks, leveling) > gate > gain > effect > cutoff
let cleanupModule,
  cleanupBroken = false;
const cleansVoice = (p) => p.denoise && !cleanupBroken;
async function prepareVoice(ac) {
  await Promise.all([
    ac.audioWorklet.addModule("voice-cutoff.js"),
    ac.audioWorklet.addModule("voice-effects.js"),
    ac.audioWorklet.addModule("voice-cleanup.js"),
  ]);
}
async function loadCleanup() {
  if (cleanupModule || cleanupBroken) return;
  try {
    const file = await fetch("rnnoise.wasm");
    cleanupModule = await WebAssembly.compile(await file.arrayBuffer());
  } catch (e) {
    cleanupBroken = true;
    console.warn("Noise removal", e.message);
  }
}
const cleanupOptions = (p) => ({
  denoise: cleansVoice(p),
  clicks: cleansVoice(p) && p.clicks,
  level: cleansVoice(p) && p.auto,
});
function micChain(ac, stream, p, { music = false, onLevel, onCut } = {}) {
  const mono = {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: "explicit",
  };
  const source = ac.createMediaStreamSource(stream),
    analyser = ac.createAnalyser(),
    gate = ac.createGain(),
    gain = ac.createGain(),
    guard = new AudioWorkletNode(ac, "voice-cutoff");
  let cleaner, effect;
  analyser.fftSize = 1024;
  const samples = new Float32Array(analyser.fftSize);
  guard.port.onmessage = (e) => onCut?.(e.data);
  if (!music) {
    if (cleanupModule)
      cleaner = new AudioWorkletNode(ac, "voice-cleanup", {
        ...mono,
        processorOptions: { module: cleanupModule, ...cleanupOptions(p) },
      });
    effect = new AudioWorkletNode(ac, "voice-effect", {
      ...mono,
      processorOptions: { effect: p.voiceEffect },
    });
  }
  // A crashed worklet outputs silence. Route around it to keep the mic usable.
  const route = () => {
    for (const node of [source, cleaner, gate, gain, effect])
      node?.disconnect();
    const front = cleaner ? source.connect(cleaner) : source;
    front.connect(analyser);
    front.connect(gate).connect(gain);
    (effect ? gain.connect(effect) : gain).connect(guard);
  };
  if (cleaner)
    cleaner.onprocessorerror = () => {
      cleaner = null;
      cleanupBroken = true;
      route();
      notice(tr("Noise removal stopped working. Your mic is still on."));
    };
  if (effect)
    effect.onprocessorerror = () => {
      effect = null;
      route();
      notice(tr("Voice effect stopped working. Your mic is still on."));
    };
  route();
  let until = 0;
  const gated = () => !music && p.gate;
  gate.gain.value = gated() ? 0 : 1;
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let energy = 0;
    for (const n of samples) energy += n * n;
    const level = Math.sqrt(energy / samples.length);
    const now = ac.currentTime;
    if (level > 10 ** ((-70 + p.gate * 0.5) / 20)) until = now + 0.2;
    const open = !gated() || now < until;
    gate.gain.setTargetAtTime(open ? 1 : 0, now, open ? 0.004 : 0.04);
    onLevel?.(open ? level : 0);
  }, 20);
  const chain = {
    source,
    gain,
    guard,
    output: guard,
    set(next) {
      p = next;
      gain.gain.value = p.gain / 100;
      guard.parameters.get("limit").value = p.micLimit;
      cleaner?.port.postMessage(cleanupOptions(p));
      effect?.port.postMessage({ effect: p.voiceEffect });
    },
    stop() {
      clearInterval(timer);
      guard.port.onmessage = null;
      for (const node of [source, cleaner, gate, gain, effect, guard])
        node?.disconnect();
      for (const node of [cleaner, effect, guard])
        node?.port.postMessage("stop");
    },
  };
  chain.set(p);
  return chain;
}

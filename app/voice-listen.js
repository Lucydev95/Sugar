"use strict";
// Incoming voice shaping for one member, after their loud voice cutoff:
// input > equalizer > stereo placement > limiter. Without any shaping the
// input goes straight to the output, so stereo stays untouched.
const eqBands = [
  ["eqBass", tr("Bass")],
  ["eqMids", tr("Mids")],
  ["eqTreble", tr("Treble")],
];
const eqLimit = 12;
const eqPresets = [
  [tr("Flat"), [0, 0, 0]],
  [tr("Clearer voice"), [-3, 3, 4]],
  [tr("Warmer"), [4, 0, -3]],
  [tr("Less harsh"), [0, -2, -6]],
];
function readEq(text) {
  const saved = new Map();
  try {
    for (const [id, bands] of Object.entries(JSON.parse(text || "{}"))) {
      if (
        !Array.isArray(bands) ||
        bands.length !== eqBands.length ||
        !bands.every(Number.isFinite)
      )
        continue;
      const safe = bands.map((n) =>
        Math.max(-eqLimit, Math.min(eqLimit, Math.round(n))),
      );
      if (safe.some(Boolean)) saved.set(id, safe);
    }
  } catch {}
  return saved;
}
const voiceEq = readEq(localStorage.voiceEq);
const eqOf = (id) => voiceEq.get(id) || eqPresets[0][1];
function saveEq(id, bands) {
  if (bands.some(Boolean)) voiceEq.set(id, bands);
  else voiceEq.delete(id);
  try {
    localStorage.voiceEq = JSON.stringify(Object.fromEntries(voiceEq));
  } catch {
    notice(
      tr("Local storage full. Equalizer changes last until you close Sugar."),
    );
  }
  peers.get(id)?.levels();
}
// Everyone keeps their left to right order, whoever else joins or leaves.
function voiceSeat(ids, id) {
  const row = [...ids].sort(),
    seat = row.indexOf(id);
  if (seat < 0 || row.length < 2) return 0;
  const reach = Math.min(0.6, 0.05 + row.length * 0.15);
  return reach * ((2 * seat) / (row.length - 1) - 1);
}
const spatialVoice = () =>
  prefs.spatial === true && !(typeof musicRoom === "function" && musicRoom());

const limiterReady = new WeakMap();
function loadLimiter(ac) {
  if (!limiterReady.has(ac))
    limiterReady.set(ac, ac.audioWorklet.addModule("voice-limiter.js"));
  return limiterReady.get(ac);
}
function listenChain(ac, input) {
  const entry = ac.createGain(),
    direct = ac.createGain(),
    output = ac.createGain();
  input.connect(entry).connect(direct).connect(output);
  let shaped,
    ready = false,
    loading = false,
    broken = false,
    active = false,
    placed = false,
    stopped = false,
    latest,
    idle;
  const targets = new WeakMap();
  function glide(param, value, seconds = 0.06) {
    if (targets.get(param) === value) return;
    targets.set(param, value);
    const now = ac.currentTime,
      from = param.value;
    param.cancelScheduledValues(0);
    param.setValueAtTime(seconds ? from : value, now);
    if (seconds) param.linearRampToValueAtTime(value, now + seconds);
  }
  function build() {
    const bands = [
      ["lowshelf", 220],
      ["peaking", 1200],
      ["highshelf", 4000],
    ].map(([type, frequency]) => {
      const band = ac.createBiquadFilter();
      band.type = type;
      band.frequency.value = frequency;
      band.Q.value = 0.6;
      return band;
    });
    const centre = ac.createGain(),
      side = ac.createGain(),
      // Equal power costs next to nothing and does not color voices like HRTF.
      pan = new StereoPannerNode(ac, {
        channelCount: 1,
        channelCountMode: "explicit",
      }),
      limiter = new AudioWorkletNode(ac, "voice-limiter", {
        channelCount: 2,
        channelCountMode: "explicit",
        outputChannelCount: [2],
      }),
      wet = ac.createGain();
    side.gain.value = wet.gain.value = 0;
    const last = bands.reduce((from, to) => from.connect(to));
    last.connect(centre).connect(limiter);
    last.connect(pan).connect(side).connect(limiter);
    limiter.connect(wet).connect(output);
    limiter.onprocessorerror = () => {
      broken = true;
      drop();
      notice(
        tr("Equalizer and spatial voice stopped working. You can still hear."),
      );
    };
    return { bands, centre, side, pan, limiter, wet };
  }
  function drop() {
    clearTimeout(idle);
    if (shaped) {
      entry.disconnect(shaped.bands[0]);
      for (const node of Object.values(shaped).flat()) node.disconnect();
      shaped.limiter.onprocessorerror = null;
      shaped.limiter.port.postMessage("stop");
    }
    shaped = null;
    active = false;
    glide(direct.gain, 1, 0);
  }
  async function load() {
    if (loading) return;
    loading = true;
    try {
      await loadLimiter(ac);
      if (stopped) return;
      ready = true;
      apply();
    } catch (e) {
      if (stopped) return;
      broken = true;
      console.warn("Voice shaping", e.message);
    }
  }
  function apply() {
    const id = latest.user.id,
      eq = eqOf(id),
      spatial = spatialVoice(),
      wanted = !broken && (spatial || eq.some(Boolean));
    if (wanted && !ready) load();
    if (wanted && ready) shaped ??= build();
    if (!shaped) return;
    if (wanted !== active) {
      active = wanted;
      clearTimeout(idle);
      if (active) entry.connect(shaped.bands[0]);
      else
        // Free the nodes once the direct path has faded in.
        idle = setTimeout(drop, 250);
      glide(direct.gain, active ? 0 : 1);
      glide(shaped.wet.gain, active ? 1 : 0);
    }
    shaped.bands.forEach((band, i) => glide(band.gain, eq[i]));
    glide(shaped.centre.gain, spatial ? 0 : 1);
    // The panner splits a centred voice at -3 dB per ear. Undo that.
    glide(shaped.side.gain, spatial ? Math.SQRT2 : 0);
    const room = users
      .filter((u) => u.id !== me && sameZone(u))
      .map((u) => u.id);
    if (spatial && room.includes(id))
      glide(shaped.pan.pan, voiceSeat(room, id), placed ? 0.5 : 0);
    placed = spatial;
    // A boost may never get louder than the voice cutoff lets this person be.
    // Placement alone may move that same power towards one ear.
    const cutoff = latest.shoutLimit / 100 || 1;
    shaped.limiter.parameters.get("ceiling").value = Math.min(
      1,
      cutoff * (spatial ? Math.SQRT2 : 1),
    );
  }
  return {
    output,
    update(peer) {
      latest = peer;
      if (!stopped) apply();
    },
    stop() {
      stopped = true;
      drop();
      for (const node of [entry, direct, output]) node.disconnect();
    },
  };
}
function equalizer(root, id) {
  const section = group(root, "equalizer");
  section.setAttribute("role", "group");
  section.setAttribute("aria-label", tr("Voice equalizer"));
  const head = group(section, "eqHead");
  head.append(el("h4", tr("Equalizer · saved for this person")));
  const show = (bands) => {
    fields.forEach((draw, i) => draw(bands[i]));
    for (const [i, [, preset]] of eqPresets.entries())
      chips.children[i].setAttribute(
        "aria-pressed",
        String(preset.every((n, band) => n === bands[band])),
      );
  };
  const set = (bands) => {
    saveEq(id, bands);
    show(bands);
  };
  const reset = button(head, tr("Reset"), () => set([0, 0, 0]));
  reset.id = "eqReset";
  reset.setAttribute("aria-label", tr("Reset equalizer"));
  const row = group(section, "eqBands");
  const fields = eqBands.map(([key, title], i) => {
    const l = el("label", title),
      n = el("span"),
      r = el("input");
    r.type = "range";
    r.id = key;
    r.min = -eqLimit;
    r.max = eqLimit;
    r.setAttribute("aria-label", title);
    r.oninput = () => {
      const bands = [...eqOf(id)];
      bands[i] = Number(r.value);
      set(bands);
    };
    l.append(n, r);
    row.append(l);
    return (value) => {
      r.value = value;
      n.textContent =
        (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(value) + " dB";
      r.setAttribute("aria-valuetext", tr("{0} decibels", value));
    };
  });
  const chips = group(section, "eqPresets");
  chips.setAttribute("role", "group");
  chips.setAttribute("aria-label", tr("Equalizer presets"));
  for (const [title, bands] of eqPresets)
    button(chips, title, () => set([...bands]));
  show(eqOf(id));
}

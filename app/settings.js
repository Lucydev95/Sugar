"use strict";
const defaults = {
  accent: "#54e8d5",
  baseColor: "#0b2038",
  density: "spacious",
  glass: 29,
  motion: true,
  gamingMode: false,
  input: "",
  output: "",
  gain: 100,
  volume: 90,
  board: 75,
  streamVolume: 80,
  echo: true,
  noise: true,
  denoise: true,
  clicks: true,
  voiceEffect: "none",
  gate: 20,
  micLimit: 75,
  globalTalk: "",
  boardKeys: false,
  auto: true,
  hotkey: false,
  joinMuted: false,
  mode: "Open",
  key: "KeyV",
  size: 1080,
  fps: 60,
  mbps: 30,
  priority: "game",
  encoder: "auto",
  codec: "auto",
  stats: true,
  adaptive: true,
  autoCheck: true,
  autoDownload: true,
  autoInstall: true,
};
let prefs = { ...defaults };
try {
  const previousPrefs = JSON.parse(localStorage.sugarPrefs || "{}");
  Object.assign(prefs, previousPrefs);
  // 0.7 saved the download toggle even if the user never opened Network.
  // Keep existing download choices. Upgraded profiles can enable installation in Settings.
  if ("autoDownload" in previousPrefs && !("autoInstall" in previousPrefs))
    prefs.autoInstall = false;
  // Respect an earlier choice to keep the microphone unprocessed.
  if (previousPrefs.noise === false && !("denoise" in previousPrefs))
    prefs.denoise = false;
} catch {}
const remember = () => (localStorage.sugarPrefs = JSON.stringify(prefs));
const devices = navigator.mediaDevices;
const tracksOff = (s) => s?.getTracks().forEach((t) => t.stop());
const audioInputs = (list, kind) =>
  list.filter(
    (d) =>
      d.kind === kind &&
      d.deviceId &&
      !["default", "communications"].includes(d.deviceId),
  );
function audioOptions(p) {
  const deviceId = p.input ? { exact: p.input } : undefined;
  if (musicRoom())
    return {
      deviceId,
      channelCount: { ideal: 2 },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
  return {
    deviceId,
    echoCancellation: p.echo,
    noiseSuppression: p.noise && !cleansVoice(p),
    autoGainControl: p.auto && !cleansVoice(p),
  };
}
async function openInput(p) {
  const music = musicRoom(),
    stream = await devices.getUserMedia({ audio: audioOptions(p) });
  stream.music = music;
  return stream;
}
async function setOutput(node, id) {
  if (!node.setSinkId) {
    if (id) throw Error("Output switching unavailable");
    return;
  }
  if (node.sinkId !== id) await node.setSinkId(id);
}
let deaf = false,
  holding = false,
  micGain,
  boardGain,
  voiceChain;
function connectInput(stream) {
  voiceChain?.stop();
  const old = mic;
  mic = stream;
  mic.getAudioTracks()[0].onended = () => {
    if (mic === stream) {
      hangup();
      notice("Microphone disconnected. Check Settings.");
    }
  };
  const music = musicRoom();
  stream.music ??= music;
  const chain = (voiceChain = micChain(context, stream, prefs, {
    music,
    onLevel: (n) => (localLevel = n),
    onCut: (cut) => {
      if (voiceChain === chain) $("micCut").hidden = !cut;
    },
  }));
  chain.music = music;
  $("micCut").hidden = true;
  micGain = chain.gain;
  chain.output.connect(mix);
  applyVoice();
  if (old !== stream) tracksOff(old);
  syncInput();
}
function applyVoice() {
  if (mic) {
    voiceChain.set(prefs);
    boardGain.gain.value = prefs.board / 100;
    mic.getAudioTracks()[0].enabled =
      !muted && !deaf && (prefs.mode === "Open" || holding);
  }
  for (const p of peers.values()) p.levels();
  label(
    "deafen",
    deaf ? "Undeafen" : "Deafen",
    deaf ? "headphone-off" : "headphones",
  );
  $("deafen").classList.toggle("active", deaf);
  $("talk").hidden = !mic || prefs.mode === "Open";
  $("talk").textContent = holding
    ? "Talking"
    : "Hold " + prefs.key.slice(3) + " to talk here";
  $("talk").classList.toggle("active", holding && !muted && !deaf);
}
function releaseTalk() {
  if (holding) {
    holding = false;
    applyVoice();
  }
}
window.addEventListener("keydown", (e) => {
  if (
    e.repeat ||
    !mic ||
    prefs.mode !== "Hold" ||
    e.code !== prefs.key ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    $("modal").open ||
    e.target.matches("input,textarea,select,[contenteditable]")
  )
    return;
  e.preventDefault();
  holding = true;
  applyVoice();
});
window.addEventListener("keyup", (e) => {
  if (e.code === prefs.key) releaseTalk();
});
window.addEventListener("blur", releaseTalk);
$("talk").onpointerdown = (e) => {
  if (!mic) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  holding = true;
  applyVoice();
};
$("talk").onlostpointercapture = releaseTalk;
$("deafen").onclick = () => {
  deaf = !deaf;
  voiceCue(deaf ? [440, 220] : [220, 440]);
  releaseTalk();
  applyVoice();
};
function group(root, cls = "pair") {
  const d = el("div", null, cls);
  root.append(d);
  return d;
}
function selectField(root, id, title, items, model) {
  const l = el("label", title),
    s = el("select");
  s.id = id;
  for (const [value, name] of items) s.add(new Option(name, value));
  s.value = String(model[id]);
  s.onchange = () =>
    (model[id] = typeof model[id] === "number" ? Number(s.value) : s.value);
  l.append(s);
  root.append(l);
  return s;
}
function slider(root, id, title, max, model, changed = () => {}) {
  const l = el("label", title),
    n = el("span"),
    r = el("input");
  r.type = "range";
  r.id = id;
  r.min = 0;
  r.max = max;
  r.value = model[id];
  n.textContent = r.value + "%";
  r.oninput = () => {
    model[id] = Number(r.value);
    n.textContent = r.value + "%";
    changed();
  };
  l.append(n, r);
  root.append(l);
}
function toggle(root, id, title, model) {
  const l = el("label", title, "switch"),
    r = el("input");
  r.type = "checkbox";
  r.id = id;
  r.checked = model[id];
  r.onchange = () => (model[id] = r.checked);
  l.append(r);
  root.append(l);
  return r;
}
function quality(root, model) {
  const enc = group(root);
  const driver = selectField(
    enc,
    "encoder",
    "Video encoder",
    [
      ["auto", "Auto · best available"],
      ["nvenc", "NVIDIA NVENC"],
      ["amf", "AMD AMF"],
      ["qsv", "Intel Quick Sync"],
      ["webrtc", "WebRTC · compatibility"],
    ],
    model,
  );
  const fmt = selectField(
    enc,
    "codec",
    "Preferred codec",
    [
      ["auto", "Auto · match viewer"],
      ["av1", "AV1"],
      ["h264", "H.264"],
    ],
    model,
  );
  const status = el("small", "Checking video encoders…", "info");
  root.append(status);
  let supported;
  const refreshCodec = () => {
    fmt.disabled = driver.value === "webrtc";
    if (fmt.disabled) {
      status.textContent = "Chromium negotiates the codec for each viewer.";
      return;
    }
    if (!supported) return;
    const list = supported.filter(
      (c) => driver.value === "auto" || driver.value === c.driver,
    );
    const match = list.filter(
      (c) => fmt.value === "auto" || fmt.value === c.codec,
    );
    status.textContent = match.length
      ? "Available · " +
        match
          .map((c) => vendorNames[c.driver] + " " + codecNames[c.codec])
          .join(" / ")
      : "No matching driver detected. Auto can also use WebCodecs. WebRTC remains available.";
  };
  for (const s of [driver, fmt]) s.addEventListener("change", refreshCodec);
  probeVideo().then((list) => {
    supported = list;
    refreshCodec();
  });
  refreshCodec();
  const pair = group(root);
  selectField(
    pair,
    "size",
    "Resolution",
    [
      [720, "HD · 720p"],
      [1080, "Full HD · 1080p"],
      [1440, "QHD · 1440p"],
      [2160, "4K · 2160p"],
    ],
    model,
  );
  selectField(
    pair,
    "fps",
    "Frame rate",
    [15, 30, 60, 120].map((f) => [f, f + " fps"]),
    model,
  );
  const row = group(root);
  selectField(
    row,
    "mbps",
    "Max bitrate per viewer",
    [4, 8, 15, 30, 50].map((n) => [n, n + " Mbps"]),
    model,
  );
  selectField(
    row,
    "priority",
    "When bandwidth drops",
    [
      ["game", "Gaming · keep resolution"],
      ["motion", "Favor motion"],
      ["detail", "Favor resolution"],
    ],
    model,
  );
}
let cleanup = () => {};
function tidy() {
  cleanup();
  cleanup = () => {};
  $("modal").className = "";
}
$("modal").addEventListener("close", () => {
  if (!$("modal").open) tidy();
});
function settings() {
  const c = modal("Settings"),
    d = { ...prefs };
  $("modal").className = "wide";
  const tabs = group(c, "tabs"),
    voice = group(c, "options"),
    sharing = group(c, "options");
  const btn = button(tabs, "Voice & audio", () => tab(false), "headphones");
  const sb = button(tabs, "Screen sharing", () => tab(true), "monitor-up");
  const net = group(c, "options"),
    readRelay = networkSettings(net, d);
  const nb = button(tabs, "Network & updates", () => tab("net"), "server");
  const look = group(c, "options"),
    appearanceTab = button(tabs, "Appearance", () => tab("look"));
  appearanceFields(look, d);
  function tab(share) {
    look.hidden = share !== "look";
    appearanceTab.classList.toggle("selected", !look.hidden);
    endTests();
    net.hidden = share !== "net";
    nb.classList.toggle("selected", !net.hidden);
    voice.hidden = !!share;
    sharing.hidden = share !== true;
    btn.classList.toggle("selected", !share);
    sb.classList.toggle("selected", share === true);
  }
  const dev = group(voice),
    checks = group(voice, "checks");
  const meter = el("meter");
  meter.min = 0;
  meter.max = 1;
  meter.title = "Local microphone level";
  const micTest = button(checks, "Test mic", testMic, "mic");
  micTest.id = "testMic";
  checks.append(meter);
  button(checks, "Test output", testTone, "volume-2").id = "testOutput";
  button(checks, "", () => refresh(true), "refresh-cw").title =
    "Refresh devices";
  const levels = group(voice);
  slider(levels, "gain", "Microphone gain", 200, d);
  slider(levels, "volume", "Voice playback", 100, d);
  const extras = group(voice);
  slider(extras, "board", "Soundboard level", 100, d);
  slider(extras, "streamVolume", "Stream playback", 100, d);
  const mode = group(voice);
  const inputMode = selectField(
    mode,
    "mode",
    "Voice mode",
    [
      ["Open", "Open mic"],
      ["Hold", "Push to talk"],
    ],
    d,
  );
  const key = selectField(
    mode,
    "key",
    "Talk key in -Sugar-",
    ["V", "T", "B", "X"].map((k) => ["Key" + k, k]),
    d,
  );
  key.disabled = d.mode === "Open";
  inputMode.addEventListener(
    "change",
    () => (key.disabled = d.mode === "Open"),
  );
  const switches = group(voice, "pair switches");
  for (const [id, title] of [
    ["echo", "Echo cancellation"],
    ["noise", "Noise suppression"],
    ["auto", "Auto gain control"],
    ["joinMuted", "Join muted"],
  ])
    toggle(switches, id, title, d);
  slider(voice, "gate", "Background noise gate", 100, d);
  slider(voice, "micLimit", "Loud mic cutoff", 100, d);
  voice.append(
    el(
      "small",
      "Mic peaks at or above this level pause your outgoing voice. It fades back after ¼ second below the limit. Lower is stricter. Set to 0 to disable. Right-click a member to adjust their incoming cutoff.",
    ),
  );
  selectField(
    voice,
    "globalTalk",
    "Global hold key · push-to-talk mode",
    [["", "Off"], ...["F6", "F7", "F8", "F9", "F10"].map((k) => [k, k])],
    d,
  );
  toggle(switches, "boardKeys", "Global soundboard · Ctrl+Alt+1–9", d);
  toggle(switches, "hotkey", "Global mute · Ctrl+Shift+M", d);
  voice.append(
    el(
      "small",
      "Letter keys work inside Sugar. Global keys work in other apps on Windows and X11 while in voice. Higher gate levels block louder background sounds.",
    ),
  );
  sharing.append(
    el(
      "p",
      "Defaults for your next share. You can adjust them each time you choose a game, window or monitor.",
    ),
  );
  quality(sharing, d);
  toggle(sharing, "adaptive", "Adaptive bitrate for direct WebCodecs video", d);
  toggle(sharing, "stats", "Show playback stats on videos", d);
  sharing.append(
    el(
      "small",
      "The capture source, encoder and connection determine the quality viewers receive. A higher bitrate uses more upload bandwidth for each viewer.",
    ),
  );
  const info = el("small", "", "info");
  info.setAttribute("role", "status");
  c.append(info);
  const actions = group(c, "actions");
  button(actions, "Reset defaults", () => {
    Object.assign(d, defaults);
    applyLook(d);
    for (const [id, val] of Object.entries(d)) {
      const input = $(id);
      if (!input || !c.contains(input)) continue;
      if (input.type === "checkbox") input.checked = val;
      else {
        input.value = val;
        if (input.type === "range") input.oninput();
      }
    }
    endTests();
    $("encoder").dispatchEvent(new Event("change"));
    key.disabled = true;
    info.textContent = "Defaults restored. Save to apply.";
  }).id = "reset";
  const save = button(actions, "Save settings", saveAll, "check");
  save.id = "save";
  save.className = "primary";
  let monitor,
    ctx,
    sound,
    frame,
    generation = 0,
    dead = false;
  function endTests() {
    generation++;
    cancelAnimationFrame(frame);
    tracksOff(monitor);
    monitor = null;
    ctx?.close();
    sound?.close();
    sound = ctx = null;
    meter.value = 0;
    label("testMic", "Test mic", "mic");
  }
  let previousDevices = "",
    revision = 0;
  async function refresh(manual = false) {
    const version = ++revision;
    try {
      const list = await devices.enumerateDevices();
      if (dead || version !== revision) return;
      const snapshot = JSON.stringify(
        list
          .filter((item) => item.kind.startsWith("audio"))
          .map(({ kind, deviceId, label }) => [kind, deviceId, label]),
      );
      if (manual) info.textContent = "Device list refreshed.";
      if (snapshot === previousDevices) return;
      previousDevices = snapshot;
      dev.replaceChildren();
      for (const [id, title, kind] of [
        ["input", "Microphone", "audioinput"],
        ["output", "Headphones or speakers", "audiooutput"],
      ]) {
        const choices = audioInputs(list, kind).map((x, i) => [
          x.deviceId,
          x.label || title + " " + (i + 1),
        ]);
        if (d[id] && !choices.some(([v]) => v === d[id]))
          choices.push([d[id], "Unavailable · choose another"]);
        selectField(
          dev,
          id,
          title,
          [["", "System default"], ...choices],
          d,
        ).addEventListener("change", endTests);
      }
    } catch {
      info.textContent = "Could not read the device list.";
    }
  }
  async function testMic() {
    if (monitor) {
      endTests();
      info.textContent = "Test stopped.";
      return;
    }
    endTests();
    const token = generation;
    try {
      const s = await openInput(d);
      if (dead || generation !== token) {
        tracksOff(s);
        return;
      }
      monitor = s;
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser(),
        buf = new Float32Array(512);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      ctx.createMediaStreamSource(s).connect(analyser);
      analyser.connect(silent);
      silent.connect(ctx.destination);
      ctx.resume();
      function loop() {
        analyser.getFloatTimeDomainData(buf);
        meter.value = Math.min(
          1,
          (Math.sqrt(buf.reduce((v, n) => v + n * n, 0) / buf.length) *
            d.gain) /
            25,
        );
        frame = requestAnimationFrame(loop);
      }
      loop();
      label("testMic", "Stop test", "mic-off");
      info.textContent =
        "Local input meter. The test does not send audio to the room.";
      refresh();
    } catch {
      endTests();
      info.textContent = "Check microphone access or choose another input.";
    }
  }
  async function testTone() {
    try {
      sound?.close();
      const ac = (sound = new AudioContext());
      await setOutput(ac, d.output);
      await ac.resume();
      if (dead || sound !== ac) return;
      const osc = ac.createOscillator(),
        gain = ac.createGain();
      gain.gain.value = d.volume * 0.001;
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.frequency.value = 523;
      osc.frequency.setValueAtTime(784, ac.currentTime + 0.22);
      osc.start();
      osc.stop(ac.currentTime + 0.45);
      osc.onended = () => {
        if (sound === ac) {
          ac.close();
          sound = null;
        }
      };
      info.textContent = d.volume
        ? "Playing two notes on the selected output."
        : "Voice playback volume is zero.";
    } catch {
      info.textContent = "That output is unavailable. Try a different device.";
    }
  }
  async function saveAll() {
    endTests();
    let nextRelay;
    try {
      nextRelay = readRelay();
    } catch (e) {
      tab("net");
      info.textContent = e.message;
      return;
    }
    save.disabled = true;
    let next;
    await syncInput();
    const current = mic,
      model = { ...d };
    try {
      if (
        current &&
        JSON.stringify(audioOptions(model)) !==
          JSON.stringify(audioOptions(prefs))
      )
        next = await openInput(model);
      const check = new Audio();
      await setOutput(check, model.output);
      if (dead || current !== mic) {
        tracksOff(next);
        return;
      }
      await Promise.all(
        [...peers.values()]
          .flatMap((p) => [p.audio, p.game])
          .concat(context || [])
          .map((n) => setOutput(n, model.output)),
      );
      if (dead || current !== mic) throw Error();
      relay = nextRelay;
      const changedUpdate = ["autoCheck", "autoDownload", "autoInstall"].some(
        (k) => model[k] !== prefs[k],
      );
      prefs = model;
      if (changedUpdate) updatePolicy();

      holding = false;
      if (next) connectInput(next);
      applyVoice();
      remember();
      $("streams").classList.toggle("noStats", !prefs.stats);
      $("modal").close();
      notice("Settings saved");
      if (mic) registerMute();
    } catch {
      tracksOff(next);
      for (const n of [...peers.values()]
        .flatMap((p) => [p.audio, p.game])
        .concat(context || []))
        setOutput(n, prefs.output).catch(() => {});
      info.textContent =
        "Could not switch devices. Check access or select System default.";
    } finally {
      save.disabled = false;
    }
  }
  const changed = () => refresh();
  // Some PulseAudio sinks don't generate devicechange. Only check while the
  // voice panel is open and preserve the selected controls between changes.
  const poll = setInterval(() => {
    if (!voice.hidden && !dead) refresh();
  }, 2500);
  devices.addEventListener("devicechange", changed);
  cleanup = () => {
    dead = true;
    applyLook(prefs);
    clearInterval(poll);
    endTests();
    devices.removeEventListener("devicechange", changed);
  };
  tab(false);
  refresh();
}
$("options").onclick = $("setupOptions").onclick = settings;
$("streams").classList.toggle("noStats", !prefs.stats);

async function registerMute() {
  bindGamingKeys();
  const ok = await api.hotkey(Boolean(mic && prefs.hotkey)).catch(() => false);
  if (!ok && mic && prefs.hotkey)
    notice("Global shortcut unavailable. Use the mic button.");
}
api.onMute(() => {
  if (mic && prefs.hotkey) $("mic").click();
});

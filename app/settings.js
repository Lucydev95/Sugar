"use strict";
const defaults = {
  language: "auto",
  accent: "#54e8d5",
  baseColor: "#0b2038",
  density: "spacious",
  glass: 29,
  backColor: "",
  panelColor: "",
  chatColor: "",
  textColor: "",
  mutedColor: "",
  radius: 100,
  fontSize: 14,
  oled: false,
  reduceMotion: "system",
  highContrast: false,
  largerText: false,
  reduceTransparency: false,
  focusAlways: false,
  stateCues: false,
  wallpaperArea: "room",
  wallpaperDim: 76,
  wallpaperBlur: 0,
  gamingMode: false,
  controller: true,
  controllerSwap: false,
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
  autoHeadset: true,
  spatial: false,
  micMonitor: true,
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
  goLiveAudio: true,
  adaptive: true,
  sharePreviews: true,
  klipy: null,
  // Whether the question about KLIPY said that it may track. In 1.3.0 it did not.
  klipyTold: true,
  clipSeconds: 60,
  clipKey: false,
  autoCheck: true,
  autoDownload: true,
  autoInstall: true,
  hideIp: false,
  serverDots: true,
  performanceMode: false,
  hdrMode: "auto",
  hdrStrength: 50,
  notifySounds: true,
  quietDeaf: true,
  notifyVolume: 60,
  soundMessage: "drop",
  soundMention: "bell",
  soundDm: "glass",
  soundJoin: "rise",
  soundLeave: "fall",
  soundCall: "pulse",
};
let prefs = { ...defaults };
try {
  const previousPrefs = JSON.parse(localStorage.sugarPrefs || "{}");
  Object.assign(prefs, previousPrefs);
  // 0.7 saved the download toggle even if the user never opened Network.
  // Keep existing download choices. Upgraded profiles can enable installation in Settings.
  if ("autoDownload" in previousPrefs && !("autoInstall" in previousPrefs))
    prefs.autoInstall = false;
  // Ask again, because that yes was given without knowing it.
  if (previousPrefs.klipy === true && !previousPrefs.klipyTold)
    prefs.klipy = null;
  // Respect an earlier choice to keep the microphone unprocessed.
  if (previousPrefs.noise === false && !("denoise" in previousPrefs))
    prefs.denoise = false;
} catch {}
// Automatic device changes are temporary: prefs holds the devices in use, while
// the saved copy keeps the person's own choice. See voice-devices.js.
const detours = {};
const remember = () => {
  const saved = { ...prefs };
  for (const kind in detours) saved[kind] = detours[kind].trail[0];
  localStorage.sugarPrefs = JSON.stringify(saved);
};
// The main process announces network addresses for handover, see handover-main.js.
const tellHiding = () => api.hideIp(prefs.hideIp).catch(() => {});
tellHiding();
const devices = navigator.mediaDevices;
const tracksOff = (s) => s?.getTracks().forEach((t) => t.stop());
const audioInputs = (list, kind) =>
  list.filter(
    (d) =>
      d.kind === kind &&
      d.deviceId &&
      !["default", "communications"].includes(d.deviceId),
  );
function audioOptions(p, music = musicRoom()) {
  const deviceId = p.input ? { exact: p.input } : undefined;
  if (music)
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
async function openInput(p, music = musicRoom()) {
  const stream = await devices.getUserMedia({ audio: audioOptions(p, music) });
  stream.music = music;
  return stream;
}
async function setOutput(node, id) {
  if (!node.setSinkId) {
    if (id) throw Error(tr("Output switching unavailable"));
    return;
  }
  if (node.sinkId !== id) await node.setSinkId(id);
}
let deaf = false,
  holding = false,
  testingMic = false,
  micGain,
  boardGain,
  voiceChain;
function connectInput(stream) {
  voiceChain?.stop();
  const old = mic;
  mic = stream;
  mic.getAudioTracks()[0].onended = () => micEnded(stream);
  context.onerror = scanSoon;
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
      !testingMic && !muted && !deaf && (prefs.mode === "Open" || holding);
  }
  for (const p of peers.values()) p.levels();
  voiceRings.changed();
  label(
    "deafen",
    deaf ? tr("Undeafen") : tr("Deafen"),
    deaf ? "headphone-off" : "headphones",
  );
  $("deafen").classList.toggle("active", deaf);
  $("talk").hidden = !mic || prefs.mode === "Open";
  $("talk").textContent = holding
    ? tr("Talking")
    : tr("Hold {0} to talk here", prefs.key.slice(3));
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
window.addEventListener("blur", () => {
  if (!globalHold) releaseTalk();
});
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
    tr("Video encoder"),
    [
      ["auto", tr("Auto · best available")],
      ["nvenc", "NVIDIA NVENC"],
      ["amf", "AMD AMF"],
      ["qsv", "Intel Quick Sync"],
      ["webrtc", tr("WebRTC · compatibility")],
    ],
    model,
  );
  const fmt = selectField(
    enc,
    "codec",
    tr("Preferred codec"),
    [
      ["auto", tr("Auto · match viewer")],
      ["av1", "AV1"],
      ["h264", "H.264"],
    ],
    model,
  );
  const status = el("small", tr("Checking video encoders…"), "info");
  root.append(status);
  let supported;
  const refreshCodec = () => {
    fmt.disabled = driver.value === "webrtc";
    if (fmt.disabled) {
      status.textContent = tr("Chromium negotiates the codec for each viewer.");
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
      ? tr(
          "Available · {0}",
          match
            .map((c) => vendorNames[c.driver] + " " + codecNames[c.codec])
            .join(" / "),
        )
      : tr(
          "No matching driver detected. Auto can also use WebCodecs. WebRTC remains available.",
        );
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
    tr("Resolution"),
    [
      [720, tr("HD · 720p")],
      [1080, tr("Full HD · 1080p")],
      [1440, tr("QHD · 1440p")],
      [2160, "4K · 2160p"],
    ],
    model,
  );
  selectField(
    pair,
    "fps",
    tr("Frame rate"),
    [15, 30, 60, 120].map((f) => [f, f + " fps"]),
    model,
  );
  const row = group(root);
  selectField(
    row,
    "mbps",
    tr("Max bitrate per viewer"),
    [4, 8, 15, 30, 50].map((n) => [n, n + " Mbps"]),
    model,
  );
  selectField(
    row,
    "priority",
    tr("When bandwidth drops"),
    [
      ["game", tr("Gaming · keep resolution")],
      ["motion", tr("Favor motion")],
      ["detail", tr("Favor resolution")],
    ],
    model,
  );
  performanceFields(root, model);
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
// Giving is optional and unlocks nothing, so this is the only place that asks.
function supportButton(parent, info) {
  const site = support.site();
  if (!site) return;
  const b = button(
    parent,
    tr("Support Sugar"),
    async () => {
      try {
        await api.donate();
        info.textContent = tr(
          "Opened {0} in your browser. Donations are optional and unlock nothing.",
          site,
        );
      } catch {
        info.textContent = tr(
          "Could not open your browser. The page is {0}",
          support.link,
        );
      }
    },
    "heart",
  );
  b.id = "support";
  b.title = tr("Optional donation. Opens {0} in your browser.", site);
}
function settings() {
  const c = modal(tr("Settings")),
    d = { ...prefs };
  $("modal").className = "wide";
  const tabs = group(c, "tabs"),
    voice = group(c, "options"),
    sharing = group(c, "options");
  const btn = button(tabs, tr("Voice & audio"), () => tab(false), "headphones");
  const sb = button(tabs, tr("Screen sharing"), () => tab(true), "monitor-up");
  const net = group(c, "options"),
    readRelay = networkSettings(net, d);
  connectionTools(net);
  const nb = button(tabs, tr("Network & updates"), () => tab("net"), "server");
  const boot = group(c, "options"),
    saveStartup = startupFields(boot);
  dataFields(boot);
  const look = group(c, "options"),
    appearanceTab = button(tabs, tr("Appearance"), () => tab("look"));
  const bootTab = button(
    tabs,
    tr("Startup & data"),
    () => tab("boot"),
    "monitor",
  );
  selectField(
    group(look),
    "language",
    tr("Language"),
    [
      ["auto", tr("Same as this computer")],
      // Each language in its own words, so it can always be found.
      ...Object.entries(tr.languages),
    ],
    d,
  );
  appearanceFields(look, d);
  const alerts = group(c, "options"),
    alertsTab = button(tabs, tr("Notifications"), () => tab("alerts"), "bell");
  alertsTab.id = "alertsTab";
  function tab(share) {
    look.hidden = share !== "look";
    appearanceTab.classList.toggle("selected", !look.hidden);
    alerts.hidden = share !== "alerts";
    alertsTab.classList.toggle("selected", !alerts.hidden);
    endTests();
    boot.hidden = share !== "boot";
    bootTab.classList.toggle("selected", !boot.hidden);
    net.hidden = share !== "net";
    nb.classList.toggle("selected", !net.hidden);
    voice.hidden = !!share;
    sharing.hidden = share !== true;
    btn.classList.toggle("selected", !share);
    sb.classList.toggle("selected", share === true);
  }
  const hint = (text) => {
    const note = el("small", text);
    voice.append(note);
    return note;
  };
  const section = (title) => voice.append(el("h4", title));
  section(tr("Devices and test"));
  const dev = group(voice),
    deviceNote = hint(""),
    checks = group(voice, "checks");
  deviceNote.id = "deviceNote";
  const meter = el("meter");
  meter.min = 0;
  meter.max = 1;
  meter.title = tr("Microphone level after cleanup and effects");
  const micTest = button(checks, tr("Test mic"), testMic, "mic");
  micTest.id = "testMic";
  checks.append(meter);
  button(checks, tr("Test output"), testTone, "volume-2").id = "testOutput";
  button(checks, "", () => refresh(true), "refresh-cw").title =
    tr("Refresh devices");
  const testCut = el("small", tr("Mic paused · too loud"));
  testCut.id = "testCut";
  testCut.setAttribute("role", "status");
  testCut.hidden = true;
  voice.append(testCut);
  const testing = group(voice, "pair switches");
  toggle(testing, "micMonitor", tr("Hear yourself"), d);
  toggle(testing, "autoHeadset", tr("Switch when a headset connects"), d);
  hint(
    tr(
      "The test plays your mic the way friends hear it, and only to you. Wear headphones to avoid feedback.",
    ),
  );
  section(tr("Microphone cleanup"));
  const cleaning = group(voice, "pair switches");
  for (const [id, title] of [
    ["denoise", tr("AI noise removal")],
    ["clicks", tr("Remove keyboard and mouse clicks")],
    ["noise", tr("Noise suppression")],
    ["echo", tr("Echo cancellation")],
    ["auto", tr("Automatic mic volume")],
  ])
    toggle(cleaning, id, title, d);
  const noiseNote = hint("");
  noiseNote.id = "noiseNote";
  const limits = group(voice);
  slider(limits, "gate", tr("Background noise gate"), 100, d);
  slider(limits, "micLimit", tr("Loud mic cutoff"), 100, d);
  hint(
    tr(
      "A higher gate blocks louder background sounds. Mic peaks at or above the cutoff pause your voice until it stays below the limit for ¼ second. Lower is stricter, 0 is off. Right-click a member to adjust their incoming cutoff.",
    ),
  );
  section(tr("Voice effect"));
  selectField(
    group(voice),
    "voiceEffect",
    tr("Voice changer"),
    [
      ["none", tr("None")],
      ["deep", tr("Deep")],
      ["high", tr("High")],
      ["chipmunk", tr("Chipmunk")],
      ["giant", tr("Giant")],
      ["robot", tr("Robot")],
      ["radio", tr("Radio")],
      ["cave", tr("Cave")],
      ["alien", tr("Alien")],
    ],
    d,
  );
  section(tr("Levels"));
  const levels = group(voice);
  slider(levels, "gain", tr("Microphone gain"), 200, d);
  slider(levels, "volume", tr("Voice playback"), 100, d);
  slider(levels, "board", tr("Soundboard level"), 100, d);
  slider(levels, "streamVolume", tr("Stream playback"), 100, d);
  section(tr("Talking"));
  const mode = group(voice);
  selectField(
    mode,
    "mode",
    tr("Voice mode"),
    [
      ["Open", tr("Open mic")],
      ["Hold", tr("Push to talk")],
    ],
    d,
  );
  const key = selectField(
    mode,
    "key",
    tr("Talk key in -Sugar-"),
    ["V", "T", "B", "X"].map((k) => ["Key" + k, k]),
    d,
  );
  selectField(
    mode,
    "globalTalk",
    tr("Global hold key · push-to-talk mode"),
    [["", tr("Off")], ...["F6", "F7", "F8", "F9", "F10"].map((k) => [k, k])],
    d,
  );
  const switches = group(voice, "pair switches");
  toggle(switches, "joinMuted", tr("Join muted"), d);
  toggle(switches, "hotkey", tr("Global mute · Ctrl+Shift+M"), d);
  toggle(switches, "boardKeys", tr("Global soundboard · Ctrl+Alt+1–9"), d);
  hint(
    tr(
      "Letter keys work inside Sugar. Global keys work in other apps on Windows and X11 while in voice.",
    ),
  );
  section(tr("Listening"));
  toggle(group(voice, "pair switches"), "spatial", tr("Spatial voice"), d);
  hint(tr("Spreads friends out around you. Works best with headphones."));
  function dependents() {
    key.disabled = d.mode === "Open";
    $("clicks").disabled = !cleansVoice(d);
    $("noise").disabled = cleansVoice(d);
    noiseNote.textContent = cleansVoice(d)
      ? tr("Noise suppression is off while AI noise removal does its job.")
      : d.denoise
        ? tr(
            "AI noise removal is unavailable. Noise suppression is used instead.",
          )
        : tr("Turn on AI noise removal to filter clicks too.");
  }
  dependents();
  // Fields update d first, then these bubble up to a running test.
  for (const type of ["input", "change"])
    voice.addEventListener(type, () => {
      dependents();
      tuneTest();
    });
  sharing.append(
    el(
      "p",
      tr(
        "Defaults for your next share. You can adjust them each time you choose a game, window or monitor.",
      ),
    ),
  );
  quality(sharing, d);
  toggle(
    sharing,
    "adaptive",
    tr("Adaptive bitrate for direct WebCodecs video"),
    d,
  );
  toggle(sharing, "goLiveAudio", tr("Include game sound when you Go Live"), d);
  toggle(sharing, "stats", tr("Show playback stats on videos"), d);
  toggle(sharing, "sharePreviews", tr("Show others a preview of my stream"), d);
  sharing.append(
    el(
      "small",
      tr(
        "The capture source, encoder and connection determine the quality viewers receive. A higher bitrate uses more upload bandwidth for each viewer.",
      ),
    ),
  );
  const info = el("small", "", "info");
  info.setAttribute("role", "status");
  if (me) notificationRules(alerts);
  else
    alerts.append(
      el(
        "small",
        tr("Join a server to choose which of its messages you hear about."),
      ),
    );
  const notifications = notificationFields(alerts, d, info);
  const bar = group(c, "savebar");
  bar.append(info);
  const actions = group(bar, "actions");
  supportButton(actions, info);
  button(actions, tr("Reset defaults"), () => {
    Object.assign(d, defaults);
    picked.add("input").add("output");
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
    look.dispatchEvent(new Event("lookreset"));
    endTests();
    $("encoder").dispatchEvent(new Event("change"));
    dependents();
    notifications.refresh();
    describeDevices();
    info.textContent = tr("Defaults restored. Save to apply.");
  }).id = "reset";
  button(actions, tr("Rules and privacy"), showRules, "flag").id = "rules";
  const save = button(actions, tr("Save settings"), saveAll, "check");
  save.id = "save";
  save.className = "primary";
  let monitor,
    ctx,
    chain,
    speaker,
    opened,
    sound,
    frame,
    retuning = false,
    generation = 0,
    dead = false;
  const picked = new Set();
  function endTests() {
    generation++;
    cancelAnimationFrame(frame);
    chain?.stop();
    tracksOff(monitor);
    ctx?.close();
    sound?.close();
    monitor = chain = speaker = sound = ctx = null;
    retuning = false;
    meter.value = 0;
    testCut.hidden = true;
    meter.classList.remove("cut");
    label("testMic", tr("Test mic"), "mic");
    if (testingMic) {
      testingMic = false;
      applyVoice();
    }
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
      if (manual) info.textContent = tr("Device list refreshed.");
      if (snapshot === previousDevices) return;
      previousDevices = snapshot;
      dev.replaceChildren();
      for (const [id, title, kind] of [
        ["input", tr("Microphone"), "audioinput"],
        ["output", tr("Headphones or speakers"), "audiooutput"],
      ]) {
        const choices = audioInputs(list, kind).map((x, i) => [
          x.deviceId,
          x.label || title + " " + (i + 1),
        ]);
        if (d[id] && !choices.some(([v]) => v === d[id]))
          choices.push([d[id], tr("Unavailable · choose another")]);
        selectField(
          dev,
          id,
          title,
          [["", tr("System default")], ...choices],
          d,
        ).addEventListener("change", () => {
          picked.add(id);
          describeDevices();
        });
      }
      describeDevices();
    } catch {
      info.textContent = tr("Could not read the device list.");
    }
  }
  function describeDevices() {
    const notes = ["input", "output"]
      .filter((kind) => detours[kind] && !picked.has(kind))
      .map((kind) => detours[kind].headset);
    const headset = notes.find(Boolean);
    deviceNote.hidden = !notes.length;
    deviceNote.textContent = headset
      ? tr(
          "Using {0} while it is connected. Pick a device to change that.",
          headset,
        )
      : tr(
          "Your usual device is disconnected. Sugar returns to it when it is back.",
        );
  }
  // Follow a headset that connects while Settings is open, but leave alone
  // anything already picked here.
  devicesMoved = () => {
    let moved = false;
    for (const kind of ["input", "output"]) {
      if (picked.has(kind) || d[kind] === prefs[kind]) continue;
      d[kind] = prefs[kind];
      moved = true;
    }
    if (!moved) return describeDevices();
    previousDevices = "";
    refresh();
    tuneTest();
  };
  // Friends hear the untreated mic only while a call is in a music room.
  const testMusic = () => !!mic && musicRoom();
  const testKey = () => {
    const music = testMusic();
    return JSON.stringify([music, audioOptions(d, music)]);
  };
  async function connectTest(token) {
    const key = testKey(),
      music = testMusic();
    let s = await openInput(d, music);
    if (dead || generation !== token) return tracksOff(s);
    if (monitor && processedWrong(s, audioOptions(d, music))) {
      tracksOff(s);
      tracksOff(monitor);
      s = await openInput(d, music);
      if (dead || generation !== token) return tracksOff(s);
    }
    const next = micChain(ctx, s, d, {
      music,
      onCut: (cut) => {
        if (chain !== next) return;
        testCut.hidden = !cut;
        meter.classList.toggle("cut", cut);
      },
    });
    chain?.stop();
    tracksOff(monitor);
    testCut.hidden = true;
    meter.classList.remove("cut");
    monitor = s;
    chain = next;
    opened = key;
    chain.output.connect(speaker.input);
    s.getAudioTracks()[0].onended = () => {
      if (monitor !== s) return;
      endTests();
      info.textContent = tr("That microphone was disconnected.");
    };
  }
  // Applies the unsaved settings to a running test. Only a different device or
  // browser setting needs the mic to be opened again.
  async function tuneTest() {
    if (!chain) return;
    speaker.volume.gain.setTargetAtTime(
      d.micMonitor ? 1 : 0,
      ctx.currentTime,
      0.01,
    );
    chain.set(d);
    if (retuning) return;
    retuning = true;
    const token = generation;
    try {
      while (
        generation === token &&
        (opened !== testKey() || ctx.sinkId !== d.output)
      ) {
        if (ctx.sinkId !== d.output) await setOutput(ctx, d.output);
        if (generation === token && opened !== testKey())
          await connectTest(token);
      }
    } catch {
      if (generation !== token) return;
      endTests();
      info.textContent = tr("That device is unavailable. Choose another one.");
    } finally {
      if (generation === token) retuning = false;
    }
  }
  async function testMic() {
    if (testingMic) {
      endTests();
      info.textContent = tr("Test stopped.");
      return;
    }
    endTests();
    const token = generation;
    // A call keeps its own mic open. Silence it so the room hears no test.
    testingMic = true;
    applyVoice();
    label("testMic", tr("Stop test"), "mic-off");
    try {
      await loadCleanup();
      if (generation !== token) return;
      const ac = (ctx = new AudioContext({ sampleRate: 48000 }));
      ac.onerror = () => {
        if (ctx !== ac) return;
        endTests();
        info.textContent = tr("That output was disconnected.");
      };
      await setOutput(ac, d.output);
      await ac.resume();
      await prepareVoice(ac);
      if (generation !== token) return;
      const analyser = ac.createAnalyser(),
        volume = ac.createGain(),
        buf = new Float32Array(1024);
      analyser.fftSize = buf.length;
      volume.gain.value = d.micMonitor ? 1 : 0;
      analyser.connect(volume).connect(ac.destination);
      speaker = { input: analyser, volume };
      await connectTest(token);
      if (generation !== token) return;
      dependents();
      function loop() {
        analyser.getFloatTimeDomainData(buf);
        meter.value = Math.min(
          1,
          Math.sqrt(buf.reduce((v, n) => v + n * n, 0) / buf.length) * 4,
        );
        frame = requestAnimationFrame(loop);
      }
      loop();
      info.textContent = mic
        ? tr(
            "{0}Only you hear this test. Friends in voice can't hear you until it stops.",
            musicRoom()
              ? tr("This is a music channel, so cleanup and effects are off. ")
              : "",
          )
        : tr("Only you hear this test.");
      refresh();
      tuneTest();
    } catch {
      if (generation !== token) return;
      endTests();
      info.textContent = tr(
        "Check microphone access or choose another device.",
      );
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
        ? tr("Playing two notes on the selected output.")
        : tr("Voice playback volume is zero.");
    } catch {
      info.textContent = tr(
        "That output is unavailable. Try a different device.",
      );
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
    try {
      wallpaper.commit();
    } catch (e) {
      tab("look");
      info.textContent = e.message;
      return;
    }
    save.disabled = true;
    try {
      await saveStartup();
    } catch (e) {
      save.disabled = false;
      tab("boot");
      info.textContent = e.message;
      return;
    }
    // Wait for a headset switch in progress, then hold off the next one.
    await takeTurn(() => applyAll(nextRelay)).catch(() => {});
  }
  async function applyAll(nextRelay) {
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
      if (next && processedWrong(next, audioOptions(model))) {
        tracksOff(next);
        tracksOff(current);
        next = await openInput(model);
      }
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
      api.keepRelay(relay).catch(() => {});
      const changedUpdate = ["autoCheck", "autoDownload", "autoInstall"].some(
        (k) => model[k] !== prefs[k],
      );
      const left = {};
      for (const kind of picked) left[kind] = prefs[kind];
      const enabling = model.autoHeadset && !prefs.autoHeadset;
      const newLanguage = model.language !== prefs.language;
      const hiding = model.hideIp !== prefs.hideIp;
      prefs = model;
      tellHiding();
      devicesPicked(left, enabling);
      if (changedUpdate) updatePolicy();
      gifChoiceChanged();
      joinedServers.refresh();

      holding = false;
      if (next) connectInput(next);
      applyVoice();
      remember();
      notifications.save();
      previewSoon();
      $("streams").classList.toggle("noStats", !prefs.stats);
      $("modal").close();
      if (newLanguage && changeLanguage()) return;
      if (hiding && !me) mode(joining);
      notice(
        hiding && me && !host
          ? tr(
              "Settings saved. Leave and join again to change who can see your IP.",
            )
          : newLanguage
            ? tr(
                "Settings saved. Sugar changes its language the next time it starts.",
              )
            : tr("Settings saved"),
      );
      if (mic) registerMute();
    } catch {
      tracksOff(next);
      // The call's mic may have been closed to change its processing.
      if (
        current &&
        mic === current &&
        current.getAudioTracks()[0].readyState === "ended"
      ) {
        const back = await openInput(prefs).catch(() => null);
        if (mic !== current) tracksOff(back);
        else if (back) connectInput(back);
        else hangup();
      }
      for (const n of [...peers.values()]
        .flatMap((p) => [p.audio, p.game])
        .concat(context || []))
        setOutput(n, prefs.output).catch(() => {});
      info.textContent = tr(
        "Could not switch devices. Check access or select System default.",
      );
    } finally {
      save.disabled = false;
    }
  }
  const changed = () => refresh();
  // Some PulseAudio sinks don't generate devicechange. Only check while the
  // voice panel is open and preserve the selected controls between changes.
  const poll = setInterval(() => {
    if (voice.hidden || dead) return;
    refresh();
    // The call may have moved into or out of a music room.
    tuneTest();
  }, 2500);
  devices.addEventListener("devicechange", changed);
  cleanup = () => {
    dead = true;
    devicesMoved = () => {};
    wallpaper.revert();
    applyLook(prefs);
    notifications.stop();
    clearInterval(poll);
    endTests();
    devices.removeEventListener("devicechange", changed);
  };
  tab(false);
  refresh();
}
api.language({ language: prefs.language }).catch(() => {});
// Every text is chosen while the page loads. Loading it again would end a room
// or forget the relay, which is only kept in memory.
function changeLanguage() {
  const reload = !(me || relay || installingLinux || $("start").disabled);
  api.language({ language: prefs.language, reload }).catch(() => {});
  return reload;
}
// Settings uses parts that load after this file.
$("options").onclick = $("setupOptions").onclick = () =>
  document.readyState === "loading"
    ? document.addEventListener("DOMContentLoaded", settings, { once: true })
    : settings();
$("streams").classList.toggle("noStats", !prefs.stats);

async function registerMute() {
  bindGamingKeys();
  const ok = await api.hotkey(Boolean(mic && prefs.hotkey)).catch(() => false);
  if (!ok && mic && prefs.hotkey)
    notice(tr("Global shortcut unavailable. Use the mic button."));
}
api.onMute(() => {
  serverAdmin.present();
  if (mic && prefs.hotkey) $("mic").click();
});

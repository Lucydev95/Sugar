"use strict";
// Notification sounds play only on this device, through their own audio context.
// They never touch the call's context or mix, so friends, recordings, clips and
// streams can't pick them up.
const notifyKinds = {
  message: { title: tr("New message"), key: "soundMessage", rank: 2, gap: 4000 },
  mention: { title: tr("Mention"), key: "soundMention", rank: 4, gap: 2000 },
  dm: { title: tr("Direct message"), key: "soundDm", rank: 3, gap: 2000 },
  join: { title: tr("Someone joins voice"), key: "soundJoin", rank: 1, gap: 2000 },
  leave: {
    title: tr("Someone leaves voice"),
    key: "soundLeave",
    rank: 1,
    gap: 2000,
  },
  call: {
    title: tr("Party, invitation or event"),
    key: "soundCall",
    rank: 3,
    gap: 2000,
  },
};
// Each note: start, pitch, how long it rings, strength, then optional details.
const builtInSounds = {
  drop: {
    title: tr("Drop"),
    notes: [[0, 430, 0.2, 1, { to: 1080, slide: 0.07 }]],
  },
  bell: {
    title: tr("Bell"),
    notes: [
      [0, 1047, 1.1, 0.7],
      [0, 2094, 0.6, 0.25],
      [0, 2890, 0.35, 0.16],
      [0, 5650, 0.12, 0.08],
    ],
  },
  glass: {
    title: tr("Glass"),
    trim: 0.7,
    notes: [
      [0, 1568, 0.35, 0.5],
      [0, 4390, 0.12, 0.12],
      [0.09, 2349, 0.55, 0.5],
      [0.09, 6580, 0.15, 0.08],
    ],
  },
  soft: {
    title: tr("Soft"),
    notes: [
      [0, 349, 0.6, 0.7, { rise: 0.05 }],
      [0.05, 523, 0.55, 0.4, { rise: 0.06 }],
    ],
  },
  pulse: {
    title: tr("Pulse"),
    notes: [
      [0, 392, 0.13, 1, { wave: "triangle" }],
      [0, 196, 0.13, 0.5],
      [0.16, 587, 0.26, 1, { wave: "triangle" }],
      [0.16, 294, 0.26, 0.5],
    ],
  },
  arcade: {
    title: tr("Arcade"),
    trim: 0.6,
    notes: [
      [0, 523, 0.08, 1, { wave: "square" }],
      [0.07, 784, 0.08, 1, { wave: "square" }],
      [0.14, 1047, 0.2, 1, { wave: "square" }],
    ],
  },
  rise: {
    title: tr("Rise"),
    trim: 0.8,
    notes: [
      [0, 440, 0.16, 0.8],
      [0.09, 659, 0.28, 0.8],
      [0.09, 1318, 0.12, 0.12],
    ],
  },
  fall: {
    title: tr("Fall"),
    trim: 0.8,
    notes: [
      [0, 659, 0.16, 0.8],
      [0.09, 440, 0.28, 0.8],
      [0.09, 880, 0.12, 0.12],
    ],
  },
};
const soundLimits = { seconds: 5, bytes: 1024 * 1024, count: 12 };

// Preferences come from local storage, which can be old or damaged.
function cleanSoundPrefs(p) {
  for (const { key } of Object.values(notifyKinds))
    if (
      typeof p[key] !== "string" ||
      !(
        p[key] === "off" ||
        Object.hasOwn(builtInSounds, p[key]) ||
        /^own-[0-9a-f-]{36}$/.test(p[key])
      )
    )
      p[key] = defaults[key];
  for (const key of ["notifySounds", "quietDeaf"])
    if (typeof p[key] !== "boolean") p[key] = defaults[key];
  if (!(p.notifyVolume >= 0 && p.notifyVolume <= 100))
    p.notifyVolume = defaults.notifyVolume;
  p.notifyVolume = Number(p.notifyVolume);
}
cleanSoundPrefs(prefs);

// Bring every sound to a similar, moderate loudness. This also repairs samples
// that are not numbers, which a crafted file can hold.
function levelSound(buffer, trim = 1) {
  const span = Math.max(1, Math.round(buffer.sampleRate * 0.05));
  let peak = 0,
    loudest = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      if (!Number.isFinite(data[i])) data[i] = 0;
      peak = Math.max(peak, Math.abs(data[i]));
      sum += data[i] ** 2;
      if (i % span === span - 1 || i === data.length - 1) {
        loudest = Math.max(loudest, Math.sqrt(sum / span));
        sum = 0;
      }
    }
  }
  if (peak < 0.0005) return false;
  const gain = Math.min((0.13 * trim) / loudest, 0.4 / peak, 8);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] *= gain;
  }
  return true;
}
async function renderSound(id) {
  const { notes, trim } = builtInSounds[id];
  const length = Math.max(...notes.map(([at, , ring]) => at + ring)) + 0.03;
  const ac = new OfflineAudioContext(1, Math.ceil(length * 48000), 48000),
    // Takes the edge off square waves.
    soften = ac.createBiquadFilter();
  soften.frequency.value = 7000;
  soften.connect(ac.destination);
  for (const [at, pitch, ring, strength, more = {}] of notes) {
    const osc = ac.createOscillator(),
      gain = ac.createGain(),
      rise = more.rise || 0.005;
    osc.type = more.wave || "sine";
    osc.frequency.setValueAtTime(pitch, at);
    if (more.to)
      osc.frequency.exponentialRampToValueAtTime(more.to, at + more.slide);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(strength, at + rise);
    gain.gain.exponentialRampToValueAtTime(strength * 0.001, at + ring);
    gain.gain.linearRampToValueAtTime(0, at + ring + 0.01);
    osc.connect(gain).connect(soften);
    osc.start(at);
    osc.stop(at + ring + 0.02);
  }
  const buffer = await ac.startRendering();
  levelSound(buffer, trim);
  return buffer;
}

// Your own sounds: id -> { name, blob }. Read only when something needs them.
const ownSounds = new Map();
let ownSoundsReady;
function soundStore() {
  return new Promise((ok, no) => {
    const r = indexedDB.open("SugarNotifications", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("sounds");
    r.onerror = () => no(r.error);
    r.onsuccess = () => ok(r.result);
  });
}
function loadOwnSounds() {
  return (ownSoundsReady ??= (async () => {
    const db = await soundStore();
    try {
      await new Promise((ok, no) => {
        const cursor = db
          .transaction("sounds")
          .objectStore("sounds")
          .openCursor();
        cursor.onerror = () => no(cursor.error);
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (!c) return ok();
          const { name, blob } = c.value || {};
          if (typeof name === "string" && blob instanceof Blob)
            ownSounds.set(c.key, { name, blob });
          c.continue();
        };
      });
    } finally {
      db.close();
    }
  })().catch((e) => {
    ownSoundsReady = null;
    throw e;
  }));
}
async function storeOwnSounds(added, removed) {
  for (const [id, sound] of added) ownSounds.set(id, sound);
  for (const id of removed) ownSounds.delete(id);
  const db = await soundStore();
  try {
    await new Promise((ok, no) => {
      const tx = db.transaction("sounds", "readwrite"),
        store = tx.objectStore("sounds");
      for (const [id, { name, blob }] of added) store.put({ name, blob }, id);
      for (const id of removed) store.delete(id);
      tx.oncomplete = ok;
      tx.onabort = () => no(tx.error);
    });
  } finally {
    db.close();
  }
}
// How long a file claims to be. Some formats only know after a jump to the end.
async function soundLength(blob) {
  const probe = new Audio(),
    url = URL.createObjectURL(blob);
  let timer;
  try {
    return await new Promise((ok, no) => {
      timer = setTimeout(no, 5000);
      probe.preload = "metadata";
      probe.onerror = no;
      probe.onloadedmetadata = probe.ondurationchange = () => {
        if (Number.isFinite(probe.duration)) ok(probe.duration);
        else if (probe.readyState) probe.currentTime = 1e7;
      };
      probe.src = url;
    });
  } finally {
    clearTimeout(timer);
    probe.onerror = probe.onloadedmetadata = probe.ondurationchange = null;
    probe.removeAttribute("src");
    probe.load();
    URL.revokeObjectURL(url);
  }
}
// Throws an Error whose message can be shown as it is.
async function readSound(blob) {
  if (blob.size > soundLimits.bytes)
    throw Error(tr("That file is over 1 MB. Choose a smaller one."));
  const long = tr("That sound is too long. Choose one of up to 5 seconds.");
  let buffer, seconds;
  try {
    // Check before decoding, since a small file can hold hours of audio.
    seconds = await soundLength(blob);
    if (seconds <= soundLimits.seconds + 0.1)
      buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(
        await blob.arrayBuffer(),
      );
  } catch {
    throw Error(tr("Sugar can't play that file. Try a WAV, MP3 or OGG sound."));
  }
  if (!buffer || buffer.duration > soundLimits.seconds + 0.1) throw Error(long);
  if (!levelSound(buffer)) throw Error(tr("That file is silent. Choose another."));
  return buffer;
}

const soundBuffers = new Map();
function soundBuffer(id, sound) {
  let buffer = soundBuffers.get(id);
  if (!buffer) {
    buffer = sound ? readSound(sound.blob) : renderSound(id);
    soundBuffers.set(id, buffer);
    buffer.catch(() => soundBuffers.delete(id));
  }
  return buffer;
}
// The audio context opens for a sound and closes soon after, so an idle Sugar
// holds no audio device.
const soundPlayer = {
  ac: null,
  playing: null,
  turn: 0,
  rest(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.ac?.close().catch(() => {});
      this.ac = this.playing = null;
    }, ms);
  },
  stop() {
    this.turn++;
    if (!this.playing) return;
    const { source, gain } = this.playing,
      now = this.ac.currentTime;
    this.playing = null;
    gain.gain.setTargetAtTime(0, now, 0.008);
    source.stop(now + 0.05);
    this.rest(300);
  },
  async play(buffer, volume, output) {
    const turn = ++this.turn,
      ac = (this.ac ??= new AudioContext());
    this.rest(15000);
    try {
      await setOutput(ac, output);
      await ac.resume();
    } catch (e) {
      if (turn === this.turn) this.rest(0);
      throw e;
    }
    if (turn !== this.turn || ac !== this.ac) return;
    this.stop();
    const source = ac.createBufferSource(),
      gain = ac.createGain();
    source.buffer = buffer;
    gain.gain.value = volume / 100;
    source.connect(gain).connect(ac.destination);
    source.start();
    this.playing = { source, gain };
    // An output that was asleep can take a second or more to start, so wait for
    // the sound to end instead of guessing. The timer covers one that never does.
    source.onended = () => {
      if (this.playing?.source === source) this.rest(500);
    };
    this.rest(15000);
  },
};
async function playNotify(kind) {
  const { key } = notifyKinds[kind],
    { notifyVolume, output } = prefs;
  let id = prefs[key],
    buffer;
  if (id.startsWith("own-")) {
    await loadOwnSounds().catch(() => {});
    const sound = ownSounds.get(id);
    if (sound) buffer = await soundBuffer(id, sound).catch(() => null);
    // A sound that is gone or damaged falls back to the usual one.
    if (!buffer) id = defaults[key];
  }
  buffer ||= await soundBuffer(id);
  await soundPlayer.play(buffer, notifyVolume, output);
}

// Whether someone is using this window right now.
const windowInUse = () =>
  windowFocused &&
  document.hasFocus() &&
  document.visibilityState === "visible";
// Whether a channel is being looked at. A dialog or party covers it. Assign a new function to replace this,
// for example when the chat is also open in a window of its own.
function isReading(key) {
  return (
    windowInUse() &&
    !!me &&
    key === channel &&
    !$("modal").open &&
    !document.querySelector(".partyOpen")
  );
}
function isReadingPrivate(id) {
  return (
    windowInUse() && chatWith === id && $("modal").open && !!$("dmList")
  );
}
// Sharing "All computer audio" on Windows sends everything the computer plays.
const sharingAllSound = () =>
  !!display?.getAudioTracks().length && activeProfile?.shareAudio === "system";

const lastHeard = {},
  lastPlayed = {};
let latestSound = null,
  waitingSound = null;
// Ask for a sound. info says what happened: { channel, party, from, message }.
// shouldNotify in notify.js has the rules of this server and Do Not Disturb.
function notifySound(kind, info = {}) {
  const k = notifyKinds[kind];
  if (!k || !prefs.notifySounds || !prefs.notifyVolume) return false;
  if (prefs[k.key] === "off" || (info.from && info.from === me)) return false;
  if (deaf && prefs.quietDeaf && !["mention", "dm"].includes(kind))
    return false;
  if (sharingAllSound()) return false;
  if (!shouldNotify(kind, info)) return false;
  const now = performance.now(),
    recent = now - (lastHeard[kind] ?? -Infinity) < k.gap;
  lastHeard[kind] = now;
  // A lively chat makes one sound, then another only after a pause or a while.
  if (recent && now - (lastPlayed[kind] ?? -Infinity) < 20000) return false;
  if (
    latestSound &&
    now - latestSound.time < 1500 &&
    k.rank <= notifyKinds[latestSound.kind].rank
  )
    return false;
  if (!waitingSound)
    // Things that happen together become the most important one.
    setTimeout(() => {
      const next = waitingSound;
      waitingSound = null;
      latestSound = { kind: next, time: performance.now() };
      lastPlayed[next] = latestSound.time;
      playNotify(next).catch(() => {});
    }, 120);
  else if (k.rank <= notifyKinds[waitingSound].rank) return false;
  waitingSound = kind;
  return true;
}
function messageSound(m, party) {
  if (m.from === me) return;
  if (party && windowInUse() && party.shown) return;
  notifySound(mentionsMe(m) ? "mention" : "message", {
    channel: party ? undefined : m.channel,
    party: party?.id,
    from: m.from,
    message: m,
  });
}
// Compares two member lists. Nothing sounds unless I was in this room before,
// so joining, switching rooms and reconnecting stay quiet.
function voiceRoomSounds(before, after) {
  const zone = $("zone").value,
    inside = (list) =>
      new Set(
        list
          .filter((u) => u.voice && (u.zone || "Lounge") === zone)
          .map((u) => u.id),
      ),
    old = inside(before),
    now = inside(after);
  if (!mic || !old.has(me) || !now.has(me)) return;
  for (const id of now)
    if (!old.has(id)) notifySound("join", { from: id, zone });
  for (const id of old)
    if (!now.has(id)) notifySound("leave", { from: id, zone });
}

// The Notifications tab in Settings. Works on the draft d until Save.
function notificationFields(c, d, info) {
  const added = new Map(),
    removed = new Set(),
    selects = new Map(),
    previews = new Map();
  const library = () =>
    [...ownSounds, ...added]
      .filter(([id]) => !removed.has(id))
      .sort(([, x], [, y]) => x.name.localeCompare(y.name));
  c.append(el("h4", tr("Sounds")));
  const switches = group(c, "pair switches");
  toggle(switches, "notifySounds", tr("Notification sounds"), d);
  toggle(switches, "quietDeaf", tr("Quiet while deafened"), d);
  slider(c, "notifyVolume", tr("Notification volume"), 100, d);
  const rows = group(c, "soundRows");
  for (const [kind, { title, key }] of Object.entries(notifyKinds)) {
    const row = group(rows, "soundRow");
    const pick = selectField(row, key, title, [], d);
    selects.set(kind, pick);
    pick.addEventListener("change", sync);
    const listen = button(row, "", () => preview(d[key]), "play");
    listen.title = tr("Play the sound for: {0}", title);
    listen.setAttribute("aria-label", listen.title);
    previews.set(kind, listen);
  }
  c.append(
    el(
      "small",
      tr("Only you hear these. Several at once become one sound. While you are deafened, only mentions and direct messages play unless you turn that off.{0}", api.windows
          ? tr(" They pause while you share all computer audio.")
          : ""),
    ),
    el("h4", tr("Your sounds")),
  );
  const list = group(c, "ownSounds"),
    file = el("input");
  file.type = "file";
  file.accept = "audio/*";
  file.hidden = true;
  file.id = "soundFile";
  const add = button(c, tr("Add a sound"), () => file.click(), "plus");
  add.id = "addSound";
  c.append(
    file,
    el(
      "small",
      tr("Up to 5 seconds and 1 MB. Kept on this device. Pick it in the list next to any event."),
    ),
  );
  function options() {
    for (const [kind, pick] of selects) {
      const { key } = notifyKinds[kind];
      pick.replaceChildren(new Option(tr("Off"), "off"));
      const groups = [
        [tr("Built in"), Object.entries(builtInSounds)],
        [tr("Your sounds"), library()],
      ];
      for (const [name, items] of groups) {
        if (!items.length) continue;
        const g = el("optgroup");
        g.label = name;
        for (const [id, s] of items) g.append(new Option(s.title || s.name, id));
        pick.append(g);
      }
      pick.value = d[key];
      if (pick.value) continue;
      // Leave the draft alone until the library has been read.
      if (!loaded) pick.append(new Option(tr("Your sound"), d[key], true, true));
      else pick.value = d[key] = defaults[key];
    }
    list.replaceChildren();
    for (const [id, sound] of library()) {
      const row = group(list, "ownSound");
      row.append(el("span", sound.name));
      const listen = button(row, "", () => preview(id), "play");
      listen.title = tr("Play {0}", sound.name);
      const drop = button(
        row,
        "",
        () => {
          soundPlayer.stop();
          if (!added.delete(id)) removed.add(id);
          for (const { key } of Object.values(notifyKinds))
            if (d[key] === id) d[key] = defaults[key];
          options();
          add.focus();
          info.textContent = tr("{0} removed. Save to apply.", sound.name);
        },
        "x",
      );
      drop.title = tr("Delete {0}", sound.name);
      for (const b of [listen, drop]) b.setAttribute("aria-label", b.title);
    }
    sync();
  }
  function sync() {
    for (const [kind, pick] of selects) {
      pick.disabled = !d.notifySounds;
      previews.get(kind).disabled = !d.notifySounds || pick.value === "off";
    }
    $("notifyVolume").disabled = $("quietDeaf").disabled = !d.notifySounds;
    add.disabled = library().length >= soundLimits.count;
    add.title = add.disabled ? tr("Delete a sound to add another") : "";
  }
  async function preview(id) {
    info.textContent = d.notifyVolume ? "" : tr("Notification volume is zero.");
    if (!d.notifyVolume) return;
    try {
      const own = added.get(id) || ownSounds.get(id);
      const buffer = await soundBuffer(id, own);
      if (c.isConnected && $("modal").open)
        await soundPlayer.play(buffer, d.notifyVolume, d.output);
    } catch (e) {
      info.textContent = soundBuffers.has(id)
        ? tr("That output is unavailable. Try a different device.")
        : e.message;
    }
  }
  file.onchange = async () => {
    const f = file.files[0];
    file.value = "";
    if (!f || add.disabled) return;
    add.disabled = true;
    info.textContent = tr("Checking the sound…");
    try {
      const buffer = await readSound(f),
        id = "own-" + crypto.randomUUID(),
        name =
          Array.from(
            f.name.replace(/\.[^.]+$/, "").replace(/[\p{Cc}\p{Cf}]/gu, " "),
          )
            .slice(0, 40)
            .join("")
            .trim() || tr("Sound");
      if (!c.isConnected) return;
      soundBuffers.set(id, Promise.resolve(buffer));
      // Copy it now, so moving the file before Save changes nothing.
      added.set(id, { name, blob: new Blob([await f.arrayBuffer()]) });
      options();
      info.textContent = tr("{0} added. Pick it next to an event, then save.", name);
    } catch (e) {
      info.textContent = e.message;
    } finally {
      sync();
    }
  };
  $("notifySounds").addEventListener("change", sync);
  let loaded = false;
  options();
  loadOwnSounds()
    .then(() => {
      loaded = true;
      if (c.isConnected) options();
    })
    .catch(() => {
      add.disabled = true;
      list.append(el("p", tr("Your own sounds can't be read right now.")));
    });
  return {
    refresh: options,
    stop() {
      soundPlayer.stop();
      for (const id of added.keys())
        if (!ownSounds.has(id)) soundBuffers.delete(id);
    },
    save() {
      if (!added.size && !removed.size) return;
      for (const id of removed) soundBuffers.delete(id);
      storeOwnSounds(added, removed).catch(() =>
        notice(tr("Your sounds could not be saved. They work until Sugar closes.")),
      );
    },
  };
}

"use strict";
let camera = null,
  overlayTimer,
  appAudio,
  localLevel = 0;
function gameTitle(s) {
  return s.id.startsWith("window:") && !!gameName(s.name);
}
async function bindGamingKeys() {
  const errors = await api
    .bindings({
      key: mic && prefs.mode === "Hold" ? prefs.globalTalk : "",
      board: !!mic && prefs.boardKeys,
    })
    .catch(() => [tr("Gaming shortcuts unavailable")]);
  if (errors.length) notice(errors.join(", "));
}
let globalHold = false;
api.onTalk((down) => {
  // The key also works while a dialog is open behind a game.
  globalHold = !!down;
  if (down) serverAdmin.present();
  if (!mic || prefs.mode !== "Hold" || !prefs.globalTalk) return;
  if (down === null) notice(tr("Global talk key unavailable"));
  holding = globalHold;
  applyVoice();
});
api.onSound((i) => {
  serverAdmin.present();
  if (!context || !prefs.boardKeys) return;
  if (i <= effects.length) effect(...effects[i - 1].slice(1));
  else {
    const b = [...clips.values()][i - 7];
    if (b) playClip(b);
  }
});
const library = new Promise((resolve, reject) => {
  const r = indexedDB.open("SugarSoundboard", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("clips");
  r.onerror = () => reject(r.error);
  r.onsuccess = () => {
    const db = r.result,
      cursor = db.transaction("clips").objectStore("clips").openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (c) {
        clips.set(c.key, c.value);
        c.continue();
      } else resolve(db);
    };
    cursor.onerror = () => reject(cursor.error);
  };
});
library.catch(() => notice(tr("Sound library unavailable")));
async function saveClip(name, blob) {
  const db = await library;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("clips", "readwrite"),
      store = tx.objectStore("clips");
    if (blob) store.put(blob, name);
    else store.delete(name);
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
  });
}
async function playClip(b) {
  const ac = context;
  try {
    const buffer =
      b instanceof Blob ? await ac.decodeAudioData(await b.arrayBuffer()) : b;
    if (context === ac) play(buffer);
  } catch {
    notice(tr("Clip unavailable"));
  }
}
function addPip(fig, v) {
  const b = button(fig, tr("PiP"), async () => {
    try {
      if (document.pictureInPictureElement === v)
        await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      notice(
        tr("Picture-in-picture unavailable. Wait for video and try again."),
      );
    }
  });
  b.className = "pip";
  b.title = tr("Picture-in-picture");
}
function cameraTile(p) {
  if (!p.camLive || !p.webcam) {
    if (p.camFig) {
      const old = p.camFig.querySelector("video");
      if (document.pictureInPictureElement === old)
        document.exitPictureInPicture().catch(() => {});
      old.srcObject = null;
      p.camFig.remove();
    }
    p.camFig = null;
    $("streams").hidden = !$("streams").childElementCount;
    return;
  }
  if (p.camFig) return;
  const fig = (p.camFig = el("figure")),
    v = el("video");
  fig.dataset.speaker = p.user.id || me;
  v.autoplay = true;
  v.muted = true;
  v.playsInline = true;
  v.srcObject = new MediaStream([p.webcam]);
  v.onclick = () => fig.requestFullscreen().catch(() => {});
  fig.append(v, el("figcaption", tr("{0} · Camera", p.user.name)));
  addPip(fig, v);
  tileControls(fig);
  $("streams").append(fig);
  $("streams").hidden = false;
}
const localCam = { user: { name: tr("You") } };
function cameraOff() {
  tracksOff(camera);
  camera = null;
  localCam.camLive = false;
  cameraTile(localCam);
  $("gaming").classList.remove("active");
  updateMedia();
}
async function cameraOn(id) {
  const session = me;
  try {
    const s = await devices.getUserMedia({
      video: {
        deviceId: id ? { exact: id } : undefined,
        width: { ideal: 1280 },
        height: { ideal: 720 },
        frameRate: { ideal: 30 },
      },
      audio: false,
    });
    if (me !== session || camera) return tracksOff(s);
    camera = s;
    localCam.camLive = true;
    localCam.webcam = s.getVideoTracks()[0];
    localCam.webcam.onended = cameraOff;
    cameraTile(localCam);
    $("gaming").classList.add("active");
    updateMedia();
    $("modal").close();
  } catch {
    notice(tr("Unable to open the camera. Check device permissions."));
  }
}
function toggleOverlay() {
  if (overlayTimer) {
    clearInterval(overlayTimer);
    overlayTimer = null;
    api.overlay(null);
    return;
  }
  let last = "",
    busy = false;
  overlayTimer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const active = [];
      if (mic && localLevel > 0.008 && mic.getAudioTracks()[0].enabled)
        active.push(tr("You"));
      if (mic)
        await Promise.all(
          [...peers.values()].map(async (p) => {
            const t = p.pc
              .getTransceivers()
              .find((t) => t.receiver.track.kind === "audio");
            if (!t || !sameZone(users.find((u) => u.id === p.user.id))) return;
            for (const v of (await t.receiver.getStats()).values())
              if (v.type === "inbound-rtp" && v.audioLevel > 0.008)
                active.push(p.user.name);
          }),
        );
      const lines = active.length
        ? active
        : ["Sugar · " + (mic ? tr("Listening") : tr("Voice off"))];
      if (overlayTimer && JSON.stringify(lines) !== last) {
        last = JSON.stringify(lines);
        await api.overlay(lines);
      }
    } catch {
      last = "";
    } finally {
      busy = false;
    }
  }, 160);
}
function endAppSound() {
  if (!appAudio) return;
  appAudio.ac.close();
  appAudio = null;
  api.appSound(null);
}
async function startAppSound(id) {
  const ac = new AudioContext({ sampleRate: 48000 }),
    out = ac.createMediaStreamDestination();
  appAudio = { ac, out, time: 0, rest: new Uint8Array() };
  await ac.resume();
  await api.appSound(id);
  return out.stream.getAudioTracks()[0];
}
api.onPCM((bytes) => {
  const state = appAudio;
  if (!state) return;
  if (!bytes) {
    const track = state.out.stream.getAudioTracks()[0];
    if (display?.getAudioTracks().includes(track)) {
      display.removeTrack(track);
      track.stop();
      updateMedia();
    }
    endAppSound();
    notice(tr("Application audio unavailable. No system audio substituted."));
    return;
  }
  const { ac, out, rest } = state;
  const data = new Uint8Array(rest.length + bytes.length);
  data.set(rest);
  data.set(bytes, rest.length);
  const frames = Math.floor(data.length / 4);
  state.rest = data.slice(frames * 4);
  if (!frames) return;
  const pcm = new Int16Array(data.buffer, 0, frames * 2),
    buffer = ac.createBuffer(2, frames, 48000);
  for (let c = 0; c < 2; c++) {
    const a = buffer.getChannelData(c);
    for (let i = 0; i < frames; i++) a[i] = pcm[i * 2 + c] / 32768;
  }
  if (state.time > ac.currentTime + 0.35) return;
  const node = ac.createBufferSource();
  node.buffer = buffer;
  node.connect(out);
  if (state.time < ac.currentTime) state.time = ac.currentTime + 0.04;
  node.start(state.time);
  state.time += buffer.duration;
});
function stopGaming() {
  if (overlayTimer) toggleOverlay();
  if (camera) cameraOff();
  endConsent();
}
$("gaming").onclick = () => {
  const c = modal(tr("Gaming"));
  button(
    c,
    prefs.gamingMode ? tr("Exit gaming mode") : tr("Enter gaming mode"),
    () => {
      prefs.gamingMode = !prefs.gamingMode;
      remember();
      applyLook(prefs);
      $("modal").close();
    },
  ).id = "focusMode";
  c.append(
    el(
      "small",
      tr(
        "Overlay works best in windowed or borderless games. Global talk, soundboard keys and the noise gate are in Voice settings.",
      ),
    ),
  );
  button(
    c,
    overlayTimer ? tr("Hide speaker overlay") : tr("Show speaker overlay"),
    () => {
      toggleOverlay();
      $("modal").close();
    },
    "audio-lines",
  ).id = "overlay";
  c.append(el("h4", tr("Webcam · visible to everyone in this server")));
  if (camera) button(c, tr("Stop camera"), cameraOffAndClose).id = "camera";
  else {
    const sel = el("select");
    sel.id = "webcams";
    sel.add(new Option(tr("Default camera"), ""));
    c.append(sel);
    devices
      .enumerateDevices()
      .then((ds) =>
        ds
          .filter((d) => d.kind === "videoinput" && d.deviceId)
          .forEach((d, i) =>
            sel.add(new Option(d.label || tr("Camera {0}", i + 1), d.deviceId)),
          ),
      );
    button(c, tr("Start camera"), () => cameraOn(sel.value)).id = "camera";
  }
  recordingMenu(c);
  clipMenu(c);
};
function cameraOffAndClose() {
  cameraOff();
  $("modal").close();
}

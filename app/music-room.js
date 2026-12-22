"use strict";
// Music channels: stereo microphone, no voice processing, higher bitrate.
const audioRates = { voice: 64000, music: 256000, stream: 160000 };
const musicRoom = (name = $("zone").value) => meta?.music?.[name] === true;
let roomMusic = false,
  inputSync = null;
const inputStale = () =>
  !!mic && (mic.music !== musicRoom() || voiceChain.music !== musicRoom());
const processed = (stream) => {
  const s = stream.getAudioTracks()[0].getSettings();
  return s.echoCancellation || s.noiseSuppression || s.autoGainControl;
};
// Reopen the mic until it fits the current room. Everything is checked again
// after each await, because people switch rooms faster than devices open.
function syncInput() {
  if (!inputSync && inputStale()) inputSync = reopenInput();
  return inputSync;
}
async function reopenInput() {
  try {
    while (inputStale()) {
      const current = mic,
        music = musicRoom();
      let next = null;
      try {
        next = await openInput(prefs);
      } catch (e) {
        console.warn("Music channel input", e.message);
      }
      if (mic !== current || music !== musicRoom()) {
        tracksOff(next);
        continue;
      }
      if (next && music && processed(next) && current.music !== null) {
        // Chromium can hand out the open mic again with its old processing.
        // Close it first. The null mark makes sure that a new one is opened.
        tracksOff(next);
        tracksOff(current);
        current.music = null;
        continue;
      }
      if (!next && current.music === null) {
        hangup();
        notice("Microphone unavailable. Check Settings and rejoin.");
        return;
      }
      if (!next) {
        // Keep the working mic and only adapt its processing.
        current.music = music;
        notice("Could not reopen the mic. Still using its previous settings.");
      }
      connectInput(next || current);
    }
  } finally {
    inputSync = null;
  }
}
function roomTypeChanged() {
  for (const box of document.querySelectorAll("[data-music]"))
    box.checked = musicRoom(box.dataset.music);
  syncInput();
  if (roomMusic === musicRoom()) return;
  roomMusic = musicRoom();
  for (const p of peers.values()) p.update();
}
// The receiver's fmtp line decides if Opus is sent and decoded in stereo.
// Voice gets no maxaveragebitrate: older clients would use it as their constant
// voice bitrate. limitAudio sets the rate in current clients.
function stereoSdp(sdp) {
  if (typeof sdp !== "string") return sdp;
  let audio = 0;
  return sdp
    .split(/^(?=m=)/m)
    .map((section) => {
      if (!section.startsWith("m=audio")) return section;
      const extra = { stereo: "1", "sprop-stereo": "1" };
      if (audio++) extra.maxaveragebitrate = String(audioRates.stream);
      for (const [line, id] of section.matchAll(
        /^a=rtpmap:(\d+) opus\/48000\/2[^\r\n]*/gim,
      )) {
        const own = Object.entries(extra).map((pair) => pair.join("="));
        const format = new RegExp("^a=fmtp:" + id + " ([^\\r\\n]*)", "m");
        const found = section.match(format);
        if (found) {
          const kept = found[1]
            .split(";")
            .map((s) => s.trim())
            .filter((s) => s && !(s.split("=")[0].toLowerCase() in extra));
          section = section.replace(
            format,
            () => "a=fmtp:" + id + " " + [...kept, ...own].join(";"),
          );
        } else {
          const end = section.includes("\r\n") ? "\r\n" : "\n";
          section = section.replace(
            line,
            () => line + end + "a=fmtp:" + id + " " + own.join(";"),
          );
        }
      }
      return section;
    })
    .join("");
}
async function describeLocal(pc) {
  try {
    const { type, sdp } = await (pc.signalingState === "have-remote-offer"
      ? pc.createAnswer()
      : pc.createOffer());
    await pc.setLocalDescription({ type, sdp: stereoSdp(sdp) });
  } catch (e) {
    if (pc.signalingState === "closed") throw e;
    console.warn("Stereo negotiation", e.message);
    await pc.setLocalDescription();
  }
}
async function limitAudio(sender, stream) {
  const rate =
    audioRates[stream ? "stream" : musicRoom() ? "music" : "voice"];
  try {
    const p = sender.getParameters();
    if (!p.encodings?.length || p.encodings.every((e) => e.maxBitrate === rate))
      return;
    for (const e of p.encodings) e.maxBitrate = rate;
    await sender.setParameters(p);
  } catch (e) {
    console.warn("Audio bitrate", e.message);
  }
}
function setMusic(name, on) {
  const session = me;
  api.send({ type: "music", key: name, value: on });
  // Hosts from before music channels ignore the request.
  setTimeout(() => {
    if (session !== me || musicRoom(name) === on) return;
    roomTypeChanged();
    notice("Music quality was not changed. The host may need to update Sugar.");
  }, 3000);
}
const musicHint = () =>
  el(
    "small",
    "Sends mics in stereo at a higher bitrate, without echo cancellation, noise removal, gate or effects. Use headphones.",
  );
// Returns whether the new voice channel should start with music quality.
function musicSwitch(root, kind) {
  const model = { newMusic: false };
  if (kind === "voice") {
    const box = group(root, "localMixer");
    toggle(box, "newMusic", "Music quality (stereo)", model);
    box.append(musicHint());
  }
  return () => model.newMusic;
}
function musicList(root) {
  const list = group(root, "localMixer");
  list.append(el("h4", "Music quality (stereo)"));
  for (const name of meta.voice) {
    const id = "music-" + name,
      box = toggle(list, id, name, { [id]: musicRoom(name) });
    box.dataset.music = name;
    box.addEventListener("change", () => setMusic(name, box.checked));
  }
  list.append(musicHint());
}

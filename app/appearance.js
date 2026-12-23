"use strict";
function applyLook(d) {
  const root = document.documentElement;
  applyTheme(d);
  root.classList.toggle("compact", d.density === "compact" || d.gamingMode);
  root.classList.toggle("focusGame", d.gamingMode);
  $("gaming").title = d.gamingMode
    ? tr("Gaming mode on · click to exit or manage camera")
    : tr("Gaming tools");
}
applyLook(prefs);
const appearanceFields = themeFields;
const talkingUntil = new Map();
let talkingTick = 0;
function clearTalking() {
  talkingUntil.clear();
  voiceRings.show();
}
function showTalking() {
  if (
    ++talkingTick % 2 &&
    document.documentElement.classList.contains("saving")
  )
    return;
  if (!me || !mic) return clearTalking();
  const now = performance.now();
  for (const user of users) {
    if (!sameZone(user)) continue;
    let level = 0;
    if (user.id === me)
      level = mic.getAudioTracks()[0]?.enabled ? localLevel : 0;
    else {
      const receiver = peers
        .get(user.id)
        ?.pc.getReceivers()
        .find((r) => r.track.kind === "audio");
      for (const s of receiver?.getSynchronizationSources() || [])
        if (now - s.timestamp < 400) level = Math.max(level, s.audioLevel || 0);
    }
    voiceRings.hear(user.id, level);
    if (level > 0.008) talkingUntil.set(user.id, now + 320);
  }
  for (const [id, end] of talkingUntil) if (end < now) talkingUntil.delete(id);
  if (tucked && !popouts.any()) return;
  voiceRings.show();
}
duringCall(120, showTalking, clearTalking);

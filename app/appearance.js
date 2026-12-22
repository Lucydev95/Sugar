"use strict";
function applyLook(d) {
  const root = document.documentElement;
  applyTheme(d);
  root.classList.toggle("compact", d.density === "compact" || d.gamingMode);
  root.classList.toggle("focusGame", d.gamingMode);
  $("gaming").title = d.gamingMode
    ? "Gaming mode on · click to exit or manage camera"
    : "Gaming tools";
}
applyLook(prefs);
const appearanceFields = themeFields;
const talkingUntil = new Map();
let talkingTick = 0;
setInterval(() => {
  if (
    ++talkingTick % 2 &&
    document.documentElement.classList.contains("saving")
  )
    return;
  if (!me || !mic) {
    talkingUntil.clear();
    document
      .querySelectorAll(".speaking")
      .forEach((n) => n.classList.remove("speaking"));
    return;
  }
  const now = performance.now();
  for (const user of users) {
    if (!sameZone(user)) continue;
    let talking = false;
    if (user.id === me)
      talking = mic.getAudioTracks()[0]?.enabled && localLevel > 0.008;
    else {
      const receiver = peers
        .get(user.id)
        ?.pc.getReceivers()
        .find((r) => r.track.kind === "audio");
      talking = receiver
        ?.getSynchronizationSources()
        .some((s) => s.audioLevel > 0.008 && now - s.timestamp < 400);
    }
    if (talking) talkingUntil.set(user.id, now + 320);
  }
  for (const [id, end] of talkingUntil) if (end < now) talkingUntil.delete(id);
  document
    .querySelectorAll("[data-speaker]")
    .forEach((n) =>
      n.classList.toggle("speaking", talkingUntil.has(n.dataset.speaker)),
    );
}, 120);

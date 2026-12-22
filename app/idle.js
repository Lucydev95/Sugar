"use strict";
// Work that is only needed during a call, or while the window can be seen.
const callTimers = [];
let calling = false,
  tucked = false;
// Runs `tick` every `ms` during a call, and `change` when a call starts or ends.
function duringCall(ms, tick, change) {
  callTimers.push({ ms, tick, change, id: 0 });
}
function syncCallTimers() {
  const now = !!me && !!mic;
  if (now === calling) return;
  calling = now;
  for (const t of callTimers) {
    clearInterval(t.id);
    t.id = now ? setInterval(t.tick, t.ms) : 0;
    t.change();
  }
}
// Says something that happens only once, one after another, when the window can
// be seen. Sugar can start in the tray.
const unseen = [];
let telling = 0,
  known = false;
function noticeSeen(text) {
  unseen.push(text);
  tellNext();
}
function tellNext() {
  if (telling || !known || tucked || !unseen.length) return;
  notice(unseen.shift());
  telling = setTimeout(() => {
    telling = 0;
    tellNext();
  }, 5000);
}
// The page keeps running at full speed in the tray, for voice and streams, so
// Chromium also keeps drawing animations that nobody can see.
api.onShown((shown) => {
  known = true;
  tucked = !shown;
  document.documentElement.classList.toggle("tucked", tucked);
  tellNext();
  // Go Live does not look for games in the tray, so look right away.
  if (shown && gameTimer) findGames();
});

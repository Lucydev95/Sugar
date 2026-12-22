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
// The page keeps running at full speed in the tray, for voice and streams, so
// Chromium also keeps drawing animations that nobody can see.
api.onShown((shown) => {
  tucked = !shown;
  document.documentElement.classList.toggle("tucked", tucked);
  // Go Live does not look for games in the tray, so look right away.
  if (shown && gameTimer) findGames();
});

"use strict";
const previewEvery = 10000,
  previewLimit = 24000;
let previewTimer = 0,
  previewDue = 0,
  previewLast = -Infinity,
  previewBusy = false;
const gameOf = (title) =>
  typeof gameName === "function" ? String(gameName(title) || "") : "";

/* sharer */
const previewTargets = () =>
  display
    ? [...peers.values()].filter(
        (p) => !p.requested && p.dc?.readyState === "open",
      )
    : [];
function schedulePreview(delay) {
  const due = performance.now() + delay;
  if (previewTimer && previewDue <= due) return;
  clearTimeout(previewTimer);
  previewDue = due;
  previewTimer = setTimeout(sendPreviews, delay);
}
// Spaced out, so that a member toggling Watch cannot make us grab frames nonstop.
function previewSoon() {
  if (previewTargets().length)
    schedulePreview(Math.max(300, previewLast + 2000 - performance.now()));
}
function stopPreviews() {
  clearTimeout(previewTimer);
  previewTimer = 0;
  previewLast = -Infinity;
}
async function sendPreviews() {
  previewTimer = 0;
  if (previewBusy) return schedulePreview(500);
  const stream = display;
  if (!previewTargets().length) return;
  previewBusy = true;
  previewLast = performance.now();
  let image = "";
  try {
    if (prefs.sharePreviews) image = await previewImage(screenTrack());
  } catch (e) {
    console.warn("Stream preview", e.message);
  } finally {
    previewBusy = false;
  }
  if (display !== stream) return previewSoon();
  if (!prefs.sharePreviews) image = "";
  const game = gameOf(activeProfile.name).slice(0, 60);
  for (const p of previewTargets()) {
    if (p.dc.bufferedAmount > 65536) continue;
    // A minimized window gives no frame. Keep the last good preview then.
    if (!image && prefs.sharePreviews && p.previewStream === stream.id)
      continue;
    p.previewStream = stream.id;
    p.control({ type: "preview", stream: stream.id, image, game });
  }
  if (previewTargets().length) schedulePreview(previewEvery);
}
// Reads a single frame from the capture. Nothing stays attached in between.
async function grabFrame(track) {
  const reader = new MediaStreamTrackProcessor({
    track,
    maxBufferSize: 1,
  }).readable.getReader();
  const stop = () => reader.cancel().catch(() => {});
  const timeout = setTimeout(stop, 3000);
  try {
    return (await reader.read()).value;
  } finally {
    clearTimeout(timeout);
    stop();
  }
}
async function previewImage(track) {
  const frame = await grabFrame(track);
  if (!frame) return "";
  let canvas;
  try {
    const { displayWidth: w, displayHeight: h } = frame;
    const scale = Math.min(320 / w, 180 / h, 1);
    canvas = new OffscreenCanvas(
      Math.max(1, Math.round(w * scale)),
      Math.max(1, Math.round(h * scale)),
    );
    const c = canvas.getContext("2d", { alpha: false });
    c.imageSmoothingQuality = "medium";
    c.drawImage(frame, 0, 0, canvas.width, canvas.height);
  } finally {
    frame.close();
  }
  for (const quality of [0.7, 0.45, 0.2, 0.05]) {
    const url = await blobUrl(
      await canvas.convertToBlob({ type: "image/webp", quality }),
    );
    if (url.length <= previewLimit) return url;
  }
  return "";
}
function blobUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/* viewer */
async function receivePreview(p, m) {
  const { stream, image, game } = m;
  const valid = () =>
    p.sharing && typeof stream === "string" && stream === p.remoteStream;
  if (
    !valid() ||
    typeof game !== "string" ||
    game.length > 60 ||
    typeof image !== "string" ||
    image.length > 30000 ||
    (image && (!safeImg(image) || image.startsWith("data:image/gif")))
  )
    return;
  const turn = (p.previewTurn = (p.previewTurn || 0) + 1);
  if (image && !(await smallImage(image))) return;
  if (!valid() || p.previewTurn !== turn) return;
  p.preview = { image, game, time: Date.now() };
  streamPanel();
}
// A tiny file can still unpack into a huge picture, so check before showing it.
function smallImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve(img.naturalWidth <= 640 && img.naturalHeight <= 640);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}
function clearPreview(p) {
  p.preview = null;
  p.previewTurn = (p.previewTurn || 0) + 1;
  // On leave the peers are removed after this call.
  queueMicrotask(streamPanel);
}
function liveStreams() {
  return [...peers.values()]
    .filter((p) => p.sharing)
    .map((p) => ({
      id: p.user.id,
      name: p.user.name,
      game: p.preview?.game || "",
      image: p.preview?.image || "",
      watching: !!p.watching,
    }));
}
let lastStreams = "[]";
function announceStreams() {
  const now = JSON.stringify(liveStreams());
  if (now === lastStreams) return;
  lastStreams = now;
  window.dispatchEvent(new CustomEvent("sugar:streams"));
}

/* preview cards */
const setText = (e, text) => {
  if (e.textContent !== text) e.textContent = text;
};
function thumbnail() {
  const box = el("span", null, "thumb"),
    img = el("img");
  icon(box, "monitor-up");
  box.firstChild.className = "noPreview";
  img.alt = "";
  img.hidden = true;
  box.append(img, el("span", "LIVE", "liveBadge"));
  return box;
}
function setThumbnail(box, url) {
  const img = box.querySelector("img:not(.noPreview)");
  box.querySelector(".noPreview").hidden = !!url;
  img.hidden = !url;
  if (!url) img.removeAttribute("src");
  else if (img.src !== url) img.src = url;
}
const cards = new Map();
function newCard(p) {
  const card = button($("live"), "", (e) => {
    const keyboard = !e.detail;
    p.watch(true);
    if (keyboard) p.player?.parentElement.querySelector("button")?.focus();
  });
  card.className = "streamCard";
  const text = el("span", null, "streamText"),
    watch = el("span", tr("Watch"), "watchLabel");
  icon(watch, "monitor-up");
  text.append(el("b", p.user.name), el("small"), watch);
  card.append(thumbnail(), text);
  return card;
}
// Cards are updated in place. Rebuilding them would flicker and drop the focus.
function streamCards() {
  for (const [p, card] of cards)
    if (!p.sharing || p.watching || peers.get(p.user.id) !== p) {
      card.remove();
      cards.delete(p);
    }
  for (const p of peers.values()) {
    if (p.player) syncTile(p);
    if (!p.sharing || p.watching) continue;
    if (!cards.has(p)) cards.set(p, newCard(p));
    const card = cards.get(p),
      game = p.preview?.game || "";
    setThumbnail(card.querySelector(".thumb"), p.preview?.image || "");
    setText(card.querySelector("small"), game || tr("Sharing a screen"));
    card.setAttribute(
      "aria-label",
      tr("Watch {0}{1}", p.user.name, game ? " · " + game : ""),
    );
  }
  liveBadges();
  announceStreams();
}

/* live badges and hover preview in the member lists */
function liveBadges() {
  for (const row of document.querySelectorAll(
    "#people [data-speaker], #members [data-speaker]",
  )) {
    const id = row.dataset.speaker,
      live = id === me ? !!display : !!peers.get(id)?.sharing,
      badge = row.querySelector(".liveBadge");
    if (live && !badge) row.append(el("span", "LIVE", "liveBadge"));
    if (!live) badge?.remove();
  }
  updatePeek();
}
const peek = el("div");
let peekRow = null;
peek.id = "streamPeek";
peek.hidden = true;
peek.append(thumbnail(), el("b"), el("small"));
document.body.append(peek);
function updatePeek() {
  const p = peekRow?.isConnected && peers.get(peekRow.dataset.speaker);
  peek.hidden = !p?.sharing || $("modal").open;
  if (peek.hidden) return;
  setThumbnail(peek.firstChild, p.preview?.image || "");
  setText(peek.querySelector("b"), p.user.name);
  setText(
    peek.querySelector("small"),
    p.preview?.game || (p.watching ? tr("Watching") : tr("Sharing a screen")),
  );
  const at = peekRow.getBoundingClientRect(),
    { width, height } = peek.getBoundingClientRect();
  peek.style.left =
    (at.right + width + 16 < innerWidth
      ? at.right + 8
      : at.left - width - 8) + "px";
  peek.style.top =
    Math.max(8, Math.min(at.top, innerHeight - height - 8)) + "px";
}
function setPeek(row) {
  if (row === peekRow) return;
  peekRow = row;
  updatePeek();
}
for (const list of [$("people"), $("members")]) {
  const find = (e) => e.target.closest("[data-speaker]");
  list.addEventListener("mouseover", (e) => setPeek(find(e)));
  list.addEventListener("mouseleave", () => setPeek(null));
  list.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) setPeek(find(e));
  });
  list.addEventListener("focusout", () => setPeek(null));
  list.addEventListener("click", () => setPeek(null));
}

/* stream tiles */
function tileControls(fig, p) {
  const large = button(
    fig,
    "",
    () => setLarge(fig.classList.contains("large") ? null : fig),
    "maximize",
  );
  large.className = "tileLarge";
  large.title = tr("Make this tile large");
  large.setAttribute("aria-label", large.title);
  large.setAttribute("aria-pressed", "false");
  if (!p) return;
  const bar = group(fig, "tileVolume"),
    mute = button(bar, "", () => {
      if (p.streamLevel) p.levelBefore = p.streamLevel;
      p.streamLevel = p.streamLevel ? 0 : p.levelBefore || 100;
      p.levels();
      syncTile(p);
    }),
    range = el("input");
  range.type = "range";
  range.min = 0;
  range.max = 100;
  range.setAttribute("aria-label", tr("Stream volume"));
  range.oninput = () => {
    p.streamLevel = Number(range.value);
    p.levels();
    syncTile(p);
  };
  bar.append(range);
  mute.className = "tileMute";
  // The member dialog edits the same level.
  fig.addEventListener("mouseenter", () => syncTile(p));
  fig.addEventListener("focusin", () => syncTile(p));
  syncTile(p);
}
function syncTile(p) {
  const bar = p.player?.parentElement?.querySelector(".tileVolume");
  if (!bar) return;
  // Older versions do not say whether their stream has audio.
  bar.hidden = p.streamAudio === false;
  const mute = bar.querySelector("button"),
    range = bar.querySelector("input"),
    off = !p.streamLevel;
  if (Number(range.value) !== p.streamLevel) range.value = p.streamLevel;
  range.title = tr("Stream volume · {0}%", p.streamLevel);
  if (mute.getAttribute("aria-pressed") === String(off)) return;
  mute.replaceChildren();
  icon(mute, off ? "volume-x" : "volume-2");
  mute.setAttribute("aria-pressed", String(off));
  mute.title = off ? tr("Unmute stream") : tr("Mute stream");
  mute.setAttribute("aria-label", mute.title);
}
function setLarge(fig) {
  for (const tile of $("streams").children) {
    const on = tile === fig,
      b = tile.querySelector(".tileLarge");
    tile.classList.toggle("large", on);
    b.setAttribute("aria-pressed", String(on));
    b.title = on ? tr("Show all tiles equally") : tr("Make this tile large");
    b.setAttribute("aria-label", b.title);
  }
  arrangeTiles();
}
function arrangeTiles() {
  const root = $("streams"),
    others = root.childElementCount - 1,
    sides = others > 4 ? 2 : 1;
  root.classList.toggle(
    "focused",
    others > 0 && !!root.querySelector(":scope > .large"),
  );
  root.style.setProperty("--sides", sides);
  root.style.setProperty("--rows", Math.max(1, Math.ceil(others / sides)));
}
new MutationObserver(arrangeTiles).observe($("streams"), { childList: true });

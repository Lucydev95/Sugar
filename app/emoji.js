"use strict";
// Custom emojis, stickers and GIFs, one picker for all of them, and reactions.
const artBudget = 6e6,
  // Characters of the data URL the host stores. It refuses 87000 or more.
  artKinds = {
    emoji: { title: "Emoji", side: 112, limit: 45000 },
    sticker: { title: tr("Sticker"), side: 240, limit: 86900 },
    gif: { title: "GIF", side: 300, limit: 86900 },
  },
  builtinArt = ["gg", "hype", "wow", "brb", "win", "hello", "love", "oops"],
  firstReactions = ["👍", "❤️", "😂", "🔥", "🎉", "👀"],
  maxReactions = 20,
  oneEmoji = /^\p{RGI_Emoji}$/v,
  anyEmoji = /\p{RGI_Emoji}/gv;

/* ---- Shared artwork ---- */
// Size and movement from the file header. Null for anything we do not show.
const readHeader = (src) => (safeImg(src) ? imageHeader(src) : null);
function imageHeader(src) {
  let b;
  try {
    b = Uint8Array.from(
      atob(src.slice(src.indexOf(",") + 1).slice(0, 4096)),
      (c) => c.charCodeAt(0),
    );
  } catch {
    return null;
  }
  if (b.length < 30) return null;
  const tag = (at) => String.fromCharCode(...b.subarray(at, at + 4)),
    le = (at, n) => {
      let v = 0;
      while (n--) v = v * 256 + b[at + n];
      return v;
    };
  if (tag(0) === "GIF8") return { w: le(6, 2), h: le(8, 2), moving: true };
  if (tag(1) === "PNG\r") {
    const v = new DataView(b.buffer);
    return {
      w: v.getUint32(16),
      h: v.getUint32(20),
      moving: String.fromCharCode(...b).includes("acTL"),
    };
  }
  if (tag(0) !== "RIFF" || tag(8) !== "WEBP") return null;
  if (tag(12) === "VP8X")
    return { w: le(24, 3) + 1, h: le(27, 3) + 1, moving: !!(b[20] & 2) };
  if (tag(12) === "VP8L") {
    const v = le(21, 4);
    return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 };
  }
  if (tag(12) === "VP8 ")
    return { w: le(26, 2) & 0x3fff, h: le(28, 2) & 0x3fff };
  return null;
}
// The host sends only what was added, changed or (as null) removed.
function changedArt(assets, changes) {
  delete meta.assetChanges;
  const all = new Map(Object.entries(assets || {}));
  for (const [name, item] of Object.entries(changes))
    if (item) all.set(name, item);
    else all.delete(name);
  return Object.fromEntries(all);
}
// A JPEG has its size after a chain of parts of any length.
function jpegSize(src) {
  let b;
  try {
    b = Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (c) =>
      c.charCodeAt(0),
    );
  } catch {
    return null;
  }
  const word = (at) => b[at] * 256 + b[at + 1];
  for (let at = 2; at + 9 < b.length && b[at] === 0xff; ) {
    const kind = b[at + 1];
    if (kind === 0xff) at++;
    else if (kind >= 0xd8 && kind <= 0xda) return null;
    else if ((kind & 0xf0) === 0xc0 && ![0xc4, 0xc8, 0xcc].includes(kind))
      return { w: word(at + 7), h: word(at + 5) };
    else at += 2 + Math.max(2, word(at + 2));
  }
  return null;
}
const imageSize = (src) =>
  atob(src.slice(src.indexOf(",") + 1).slice(0, 4)).startsWith("\xff\xd8")
    ? jpegSize(src)
    : imageHeader(src);
const artCache = new WeakMap();
function artOf(name) {
  const own = Object.hasOwn(meta?.assets || {}, name) && meta.assets[name];
  if (own && typeof own === "object") {
    if (!artCache.has(own)) {
      const head = Object.hasOwn(artKinds, own.kind) && readHeader(own.src);
      artCache.set(
        own,
        head && head.w > 0 && head.h > 0 && Math.max(head.w, head.h) <= 1024
          ? {
              kind: own.kind,
              src: own.src,
              moving: !!head.moving,
              by: typeof own.by === "string" ? own.by : "",
              adder: typeof own.name === "string" ? own.name.slice(0, 32) : "",
            }
          : null,
      );
    }
    return artCache.get(own);
  }
  return builtinArt.includes(name)
    ? {
        kind: "gif",
        src: "gifs/" + name + ".gif",
        still: "gifs/" + name + ".webp",
        moving: true,
        builtin: true,
      }
    : null;
}
const artNames = () =>
  [...new Set([...Object.keys(meta?.assets || {}), ...builtinArt])].filter(
    (n) => /^[a-zA-Z0-9_-]{1,28}$/.test(n) && artOf(n),
  );
const bareName = (v) => /^:([a-zA-Z0-9_-]{1,28}):$/.exec(v)?.[1];

/* ---- Movement ---- */
const stillArt = new Map(),
  // Pages whose window is minimized or in the tray.
  hiddenPages = new Set();
let hoveredArt = [];
// The first frame as a picture of its own.
function stillOf(art) {
  if (art.still) return Promise.resolve(art.still);
  if (!stillArt.has(art.src)) {
    if (stillArt.size > 500) stillArt.clear();
    stillArt.set(
      art.src,
      new Promise((resolve) => {
        const img = new Image();
        img.onerror = () => resolve("");
        img.onload = () => {
          const c = el("canvas");
          c.width = img.naturalWidth;
          c.height = img.naturalHeight;
          c.getContext("2d").drawImage(img, 0, 0);
          resolve(c.toDataURL("image/webp"));
        };
        img.src = art.src;
      }),
    );
  }
  return stillArt.get(art.src);
}
async function moveArt(img, art, move) {
  if (img.dataset.moves === String(move)) return;
  img.dataset.moves = move;
  const src = move ? art.src : await stillOf(art);
  if (src && img.dataset.moves === String(move)) img.src = src;
}
function artImage(name, art, cls = "art " + art.kind) {
  const img = el("img", null, cls);
  img.alt = img.title = ":" + name + ":";
  img.draggable = false;
  if (!art.moving) img.src = art.src;
  else {
    img.artwork = art;
    moveArt(img, art, !calm());
  }
  return img;
}
function settleArt() {
  for (const img of everywhere("img[data-moves]"))
    moveArt(
      img,
      img.artwork,
      !hiddenPages.has(img.ownerDocument) &&
        (!calm() || hoveredArt.includes(img)),
    );
  // The page can change before gif-search.js has loaded.
  if (typeof settleGifs === "function") settleGifs();
}
function pageShown(page, shown) {
  if (shown) hiddenPages.delete(page);
  else hiddenPages.add(page);
  settleArt();
}
function hoverArt(target) {
  const next = !target?.closest
    ? []
    : target.matches("img[data-moves]")
      ? [target]
      : [
          ...(target.closest("button")?.querySelectorAll("img[data-moves]") ||
            []),
        ];
  if (!next.length && !hoveredArt.length) return;
  const before = hoveredArt;
  hoveredArt = next;
  if (!calm()) return;
  for (const img of new Set([...before, ...next]))
    moveArt(img, img.artwork, next.includes(img));
}
new MutationObserver(settleArt).observe(document.documentElement, {
  attributeFilter: ["class"],
});
api.onShown((shown) => pageShown(document, shown));

/* ---- Messages ---- */
// Fills an element with text and pictures. Unknown names stay readable text.
function emojiText(target, text) {
  const gif = gifAddress(text);
  if (gif) {
    target.replaceChildren(gifMessage(gif));
    return target;
  }
  let emojis = 0,
    rest = "";
  const nodes = [];
  for (const part of text.split(/(:[a-zA-Z0-9_-]{1,28}:)/)) {
    const name = bareName(part),
      art = name && artOf(name);
    if (art) nodes.push(artImage(name, art));
    else if (part) nodes.push(part);
    if (art?.kind === "emoji") emojis++;
    else rest += art ? "x" : part;
  }
  if (nodes.some((n) => typeof n !== "string"))
    target.replaceChildren(...nodes);
  else target.textContent = text;
  if (text.length <= 250) {
    rest = rest.replace(anyEmoji, () => {
      emojis++;
      return "";
    });
    target.classList.toggle("jumbo", !rest.trim() && emojis > 0 && emojis <= 6);
  }
  return target;
}

// Puts server emojis into finished text, such as quotes and search results.
function smallEmojis(root) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const node of nodes) {
    if (!node.data.includes(":")) continue;
    const parts = node.data.split(/(:[a-zA-Z0-9_-]{1,28}:)/).map((part) => {
      const name = bareName(part),
        art = name && artOf(name);
      return art?.kind === "emoji" ? artImage(name, art, "lineArt") : part;
    });
    if (parts.some((p) => typeof p !== "string")) node.replaceWith(...parts);
  }
  return root;
}

/* ---- Reactions ---- */
const reactorsOf = (who) =>
  who && typeof who === "object"
    ? Object.keys(who).filter((id) => who[id] === true)
    : [];
const personName = (id) =>
  id === me
    ? tr("You")
    : member(id)?.name ||
      posts.findLast((p) => p.from === id)?.name ||
      book?.[id]?.name ||
      "";
function whoReacted(value, ids) {
  const names = ids
      .map(personName)
      .filter(Boolean)
      .sort((a, b) => (b === tr("You")) - (a === tr("You")))
      .slice(0, 12),
    more = ids.length - names.length;
  if (more) names.push(tr.count(more, "{0} other", "{0} others"));
  return tr(
    "{0} reacted with {1}",
    tr.list(names),
    bareName(value) ? value : nameOfEmoji(value),
  );
}
const reactionTip = el("div");
reactionTip.id = "reactionTip";
reactionTip.popover = "manual";
reactionTip.setAttribute("aria-hidden", "true");
document.body.append(reactionTip);
let reactionTipFor = null,
  refocusReaction = null;
function showTip(chip) {
  if (chip === reactionTipFor) return;
  reactionTipFor = chip;
  if (reactionTip.matches(":popover-open")) reactionTip.hidePopover();
  if (!chip) return;
  const { body, defaultView } = chip.ownerDocument;
  if (reactionTip.parentNode !== body) body.append(reactionTip);
  const art = chip.querySelector("img");
  reactionTip.replaceChildren(
    art
      ? artImage(bareName(art.alt), artOf(bareName(art.alt)), "tipArt")
      : el("span", chip.dataset.emoji, "tipArt"),
    el("span", chip.getAttribute("aria-label")),
  );
  reactionTip.showPopover();
  const at = chip.getBoundingClientRect(),
    { width, height } = reactionTip.getBoundingClientRect();
  reactionTip.style.left =
    Math.max(8, Math.min(at.left, defaultView.innerWidth - width - 8)) + "px";
  reactionTip.style.top =
    (at.top - height - 8 > 0 ? at.top - height - 6 : at.bottom + 6) + "px";
}
const chipAt = (e) => e.target.closest?.(".reaction[data-emoji]");
function watchReactions(list, feed) {
  list.addEventListener("mouseover", (e) => showTip(chipAt(e)));
  list.addEventListener("mouseleave", () => showTip(null));
  list.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) showTip(chipAt(e));
  });
  list.addEventListener("focusout", () => showTip(null));
  feed.addEventListener("scroll", () => showTip(null));
}
watchReactions($("posts"), $("feed"));

function drawReactions(root, key, reactions, send, view = mainView) {
  if (reactionTipFor && !reactionTipFor.isConnected) showTip(null);
  const all = Object.entries(
    reactions && typeof reactions === "object" ? reactions : {},
  )
    .map(([value, who]) => [value, reactorsOf(who)])
    .filter(([value, ids]) => ids.length && value.length <= 64)
    .slice(0, 40);
  if (!all.length) return;
  const reader = roleOf(me) === "Reader",
    row = el("div", null, "reactions");
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", tr("Reactions"));
  for (const [value, ids] of all) {
    const name = bareName(value),
      art = name && artOf(name),
      mine = ids.includes(me);
    const chip = button(row, "", (e) => {
      // The list is drawn again once the host answers. Stay on the same chip.
      refocusReaction = e.detail
        ? null
        : {
            key,
            value,
            page: chip.ownerDocument,
            time: performance.now(),
          };
      send(value);
    });
    if (art) chip.append(artImage(name, art, "chipArt"), " " + ids.length);
    else chip.textContent = value + " " + ids.length;
    chip.dataset.emoji = value;
    chip.className = "reaction" + (mine ? " mine" : "");
    chip.setAttribute("aria-pressed", String(mine));
    chip.setAttribute("aria-label", whoReacted(value, ids));
    chip.querySelector("img")?.removeAttribute("title");
    if (reader) {
      chip.setAttribute("aria-disabled", "true");
      chip.onclick = null;
    }
    if (
      refocusReaction?.key === key &&
      refocusReaction.value === value &&
      performance.now() - refocusReaction.time < 3000
    )
      queueMicrotask(() => {
        const page = chip.ownerDocument;
        if (refocusReaction?.page === page && page.activeElement === page.body)
          chip.focus({ preventScroll: true });
      });
  }
  if (!reader && all.length < maxReactions) {
    const add = button(row, "", () => pickReaction(send, view), "smile");
    add.className = "reaction addReaction";
    add.title = tr("Add a reaction");
    add.setAttribute("aria-label", add.title);
  }
  root.append(row);
}
function pickReaction(send, view = mainView) {
  if (hostHas("emoji"))
    return openEmojis({
      title: tr("Add a reaction"),
      reaction: true,
      pick: send,
      view,
    });
  const root = view.modal(tr("React")),
    grid = el("div", null, "grid emoji");
  root.append(grid);
  for (const v of firstReactions)
    button(grid, v, () => {
      send(v);
      view.close();
    });
  root.append(
    el(
      "small",
      tr("The host needs a newer Sugar version for other reactions."),
    ),
  );
}

/* ---- Finding emojis ---- */
let unicodeEmojis = null,
  unicodeLoading = null;
// 80 KB of names, so only loaded once someone looks for an emoji.
function loadUnicode() {
  return (unicodeLoading ??= new Promise((resolve) => {
    const s = el("script");
    s.src = "emoji-data.js";
    s.onerror = () => {
      unicodeEmojis = [];
      resolve();
    };
    s.onload = () => {
      unicodeEmojis = Object.entries(emojiTable).map(([title, text]) => ({
        title,
        items: text
          .trim()
          .split("\n")
          .map((line) => {
            const [value, names, ...words] = line.split(" ");
            return { value, names: names.split(","), words };
          }),
      }));
      resolve();
    };
    document.head.append(s);
  }));
}
const allUnicode = () => (unicodeEmojis || []).flatMap((g) => g.items);
const skinTones = ["", "🏻", "🏼", "🏽", "🏾", "🏿"];
let skinTone = Number(localStorage["emoji.tone"]) || 0;
function tonedEmoji(value) {
  if (!skinTones[skinTone]) return value;
  const out = value.replace(
    /(\p{Emoji_Modifier_Base})\ufe0f?/gu,
    "$1" + skinTones[skinTone],
  );
  return oneEmoji.test(out) ? out : value;
}
const plainEmoji = (value) => value.replace(/[\u{1f3fb}-\u{1f3ff}]/gu, "");
function nameOfEmoji(value) {
  const base = plainEmoji(value).replaceAll("\ufe0f", ""),
    found = allUnicode().find((e) => e.value.replaceAll("\ufe0f", "") === base);
  return found ? ":" + found.names[0] + ":" : value;
}
const customEmojis = (reaction) =>
  artNames()
    .map((name) => ({
      value: ":" + name + ":",
      names: [name],
      art: artOf(name),
    }))
    .filter((e) => !reaction || e.art.kind === "emoji");
function recentEmojis(reaction) {
  let list = [];
  try {
    list = JSON.parse(localStorage["emoji.recent"] || "[]");
  } catch {}
  return [...new Set([...(Array.isArray(list) ? list : []), ...firstReactions])]
    .filter((v) => {
      if (typeof v !== "string" || v.length > 40) return false;
      const name = bareName(v);
      return name
        ? artOf(name) && (!reaction || artOf(name).kind === "emoji")
        : oneEmoji.test(v);
    })
    .slice(0, 18);
}
function usedEmoji(value) {
  try {
    localStorage["emoji.recent"] = JSON.stringify(
      [value, ...recentEmojis().filter((v) => v !== value)].slice(0, 30),
    );
  } catch {}
}
function findEmojis(query, { reaction = false, limit = 60 } = {}) {
  const terms = query
    .toLowerCase()
    .split(/[\s:]+/)
    .filter(Boolean);
  if (!terms.length) return [];
  const recent = new Set(recentEmojis().map(plainEmoji));
  const score = (e) => {
    let total = 0;
    for (const t of terms) {
      const names = e.names.map((n) => n.toLowerCase());
      if (names.includes(t)) continue;
      if (names.some((n) => n.startsWith(t))) total += 1;
      else if (names.some((n) => n.split(/[_-]/).some((p) => p.startsWith(t))))
        total += 2;
      else if (e.words?.some((w) => w.startsWith(t)) || e.art?.kind === t)
        total += 3;
      else if (t.length > 2 && names.some((n) => n.includes(t))) total += 4;
      else return null;
    }
    return total - (e.art ? 0.5 : 0) - (recent.has(e.value) ? 0.7 : 0);
  };
  return [...customEmojis(reaction), ...allUnicode()]
    .map((e) => [score(e), e])
    .filter(([s]) => s !== null)
    .sort((a, b) => a[0] - b[0])
    .slice(0, limit)
    .map(([, e]) => e);
}
function insertText(box, text, from = box.selectionStart) {
  if (
    box.value.length - (box.selectionEnd - from) + text.length >
    box.maxLength
  )
    return notice(tr("Message is too long"));
  box.setRangeText(text, from, box.selectionEnd, "end");
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

/* ---- Picker ---- */
// Pickers that may be open, at most one in each window.
const openPickers = new Map(),
  gifTab = "GIF search";
function openEmojis({
  title,
  tab = "Emoji",
  reaction = false,
  pick,
  view = mainView,
}) {
  const root = view.modal(title);
  view.dialog.className = "emojiModal";
  const head = group(root, "emojiHead"),
    search = el("input"),
    skin = button(head, "✋", () => {
      skinTone = (skinTone + 1) % skinTones.length;
      localStorage["emoji.tone"] = skinTone;
      drawTone();
      draw();
    });
  search.type = "search";
  search.id = "emojiSearch";
  head.prepend(search);
  function drawTone() {
    skin.textContent = tonedEmoji("✋");
    skin.title = tr(
      "Skin tone · {0}",
      [
        tr("default"),
        tr("light"),
        tr("medium light"),
        tr("medium"),
        tr("medium dark"),
        tr("dark"),
      ][skinTone],
    );
    skin.setAttribute("aria-label", skin.title);
  }
  drawTone();
  const tabRow = group(root, "tabs"),
    jumps = group(root, "emojiJumps"),
    list = group(root, "emojiList"),
    manage = group(root, "emojiManage"),
    foot = el("div", null, "emojiFoot"),
    names = reaction
      ? ["Emoji"]
      : [
          "Emoji",
          ...(gifSearchOffered() ? [gifTab] : []),
          "GIFs & stickers",
          "Manage",
        ],
    gifs = gifSearch(list, () => setFirst());
  root.append(foot);
  tabRow.setAttribute("role", "tablist");
  tabRow.hidden = names.length < 2;
  const tabButtons = names.map((name) => {
    const b = button(tabRow, tr.said(name), () => show(name));
    b.setAttribute("role", "tab");
    return b;
  });
  tabRow.onkeydown = (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (names.indexOf(tab) + step + names.length) % names.length;
    show(names[i]);
    tabButtons[i].focus();
  };
  function show(name) {
    tab = name;
    tabButtons.forEach((b, i) => {
      b.classList.toggle("selected", names[i] === tab);
      b.setAttribute("aria-selected", String(names[i] === tab));
      b.tabIndex = names[i] === tab ? 0 : -1;
    });
    const managing = tab === "Manage";
    manage.hidden = !managing;
    head.hidden = list.hidden = foot.hidden = managing;
    skin.hidden = tab !== "Emoji";
    // KLIPY asks for these words, in English.
    search.placeholder =
      tab === gifTab
        ? "Search KLIPY"
        : reaction
          ? tr("Search emojis")
          : tr("Search emojis, stickers and GIFs");
    search.setAttribute("aria-label", search.placeholder);
    if (tab !== gifTab) gifs.leave();
    if (managing) manageEmojis(manage);
    else manage.replaceChildren();
    draw();
  }
  const labelOf = (e) =>
    e.art
      ? e.value
      : e.names
        ? e.names.map((n) => ":" + n + ":").join(" ")
        : "";
  function cell(e) {
    const value = e.art ? e.value : tonedEmoji(e.value),
      b = el("button", e.art ? null : value, "cell");
    b.type = "button";
    b.tabIndex = -1;
    b.emoji = { ...e, value };
    b.setAttribute("aria-label", labelOf(e) || value);
    if (e.art) {
      const img = artImage(e.names[0], e.art, "cellArt");
      img.alt = "";
      img.removeAttribute("title");
      b.append(img);
      if (e.art.kind !== "emoji") {
        b.classList.add("big");
        b.append(el("span", e.names[0]));
      }
    }
    return b;
  }
  function section(name, items, jumpMark) {
    if (!items.length) return;
    const part = el("section"),
      grid = el(
        "div",
        null,
        "emojiGrid" +
          (items.every((e) => e.art && e.art.kind !== "emoji")
            ? " bigGrid"
            : ""),
      );
    part.append(el("h4", name), grid);
    part.setAttribute("aria-label", name);
    grid.append(...items.map(cell));
    // Lets the browser skip the parts outside the view.
    part.style.setProperty("--rows", Math.ceil(items.length / 9));
    list.append(part);
    if (!jumpMark) return;
    const jump = button(jumps, "", () => part.scrollIntoView());
    if (jumpMark instanceof Node) jump.append(jumpMark);
    else jump.textContent = jumpMark;
    jump.title = name;
    jump.setAttribute("aria-label", tr("Go to {0}", name));
  }
  function draw() {
    if (tab === "Manage") return jumps.replaceChildren();
    const query = search.value.trim(),
      top = list.scrollTop;
    if (tab === gifTab) {
      jumps.replaceChildren();
      jumps.hidden = true;
      search.disabled = prefs.klipy !== true;
      if (search.disabled) gifQuestion(list);
      else gifs.show(query);
      return setFirst();
    }
    search.disabled = false;
    list.replaceChildren();
    jumps.replaceChildren();
    if (query) {
      const found = findEmojis(query, { reaction }),
        big = (e) => !!e.art && e.art.kind !== "emoji",
        parts = [
          ["Emoji", found.filter((e) => !big(e))],
          ["GIFs & stickers", found.filter(big)],
        ];
      if (tab !== "Emoji") parts.reverse();
      for (const [name, items] of parts) section(tr.said(name), items);
      if (!found.length)
        list.append(
          el("p", unicodeEmojis ? tr("Nothing found.") : tr("Loading…")),
        );
    } else if (tab === "Emoji") {
      const all = allUnicode(),
        known = (v) =>
          bareName(v)
            ? { value: v, names: [bareName(v)], art: artOf(bareName(v)) }
            : {
                value: v,
                names: all.find((e) => e.value === plainEmoji(v))?.names,
              };
      const own = customEmojis(true);
      section(
        tr("Recently used"),
        recentEmojis(reaction)
          .map(known)
          .filter((e) => !e.art || e.art.kind === "emoji"),
        "🕘",
      );
      section(
        tr("This server"),
        own,
        own[0] && artImage(own[0].names[0], own[0].art, "chipArt"),
      );
      for (const g of unicodeEmojis || [])
        section(tr.said(g.title), g.items, g.items[0].value);
    } else {
      const items = customEmojis().filter((e) => e.art.kind !== "emoji");
      section(
        tr("Stickers"),
        items.filter((e) => e.art.kind === "sticker"),
      );
      section(
        tr("GIFs"),
        items.filter((e) => e.art.kind === "gif"),
      );
    }
    jumps.hidden = !jumps.childElementCount;
    list.scrollTop = query ? 0 : top;
    const first = setFirst();
    describe(query ? first : null);
  }
  // The one cell that Tab reaches. The arrow keys go on from there.
  function setFirst() {
    const first = list.querySelector(".cell");
    if (first && !list.querySelector('.cell[tabindex="0"]')) first.tabIndex = 0;
    if (tab === gifTab) describe(null);
    return first;
  }
  function describe(b) {
    foot.replaceChildren();
    // KLIPY asks for its name in these words, so they stay English.
    if (tab === gifTab)
      return foot.append(
        el("b", b?.gif.title || ""),
        el("small", "Powered by KLIPY", "poweredBy"),
      );
    if (!b)
      return foot.append(
        el(
          "small",
          reaction
            ? tr("Pick one emoji.")
            : tr(
                "Shift+click adds several. Type : and two letters in a message to find emojis faster.",
              ),
        ),
      );
    const e = b.emoji;
    foot.append(
      e.art
        ? artImage(e.names[0], e.art, "footArt")
        : el("span", e.value, "footArt"),
      el("b", labelOf(e)),
    );
  }
  function choose(b, keep) {
    if (b.gif) {
      if (!keep) view.close();
      return sendGif(view, b.gif);
    }
    usedEmoji(b.emoji.value);
    if (reaction || !keep) view.close();
    pick(b.emoji.value);
  }
  const cellOf = (e) => e.target.closest?.(".cell");
  list.onclick = (e) => cellOf(e) && choose(cellOf(e), e.shiftKey);
  list.onmouseover = list.onfocusin = (e) => {
    if (cellOf(e)) describe(cellOf(e));
  };
  list.addEventListener("focusin", (e) => {
    if (!cellOf(e)) return;
    describe(cellOf(e));
    for (const b of list.querySelectorAll('.cell[tabindex="0"]'))
      b.tabIndex = -1;
    cellOf(e).tabIndex = 0;
  });
  list.onkeydown = (e) => {
    const from = cellOf(e);
    if (!from || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key.length === 1 && e.key !== " ") return search.focus();
    if (e.key === "Backspace") return search.focus();
    const cells = [...list.querySelectorAll(".cell")],
      i = cells.indexOf(from);
    let to;
    if (e.key === "ArrowRight") to = cells[i + 1];
    else if (e.key === "ArrowLeft") to = cells[i - 1];
    else if (e.key === "Home") to = cells[0];
    else if (e.key === "End") to = cells.at(-1);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const way = e.key === "ArrowDown" ? 1 : -1,
        at = from.getBoundingClientRect();
      let line = null,
        best = Infinity;
      for (let n = i + way; cells[n]; n += way) {
        const r = cells[n].getBoundingClientRect();
        if (way * (r.top - at.top) < 4) continue;
        line ??= r.top;
        if (Math.abs(r.top - line) > 4) break;
        const off = Math.abs(r.left - at.left);
        if (off < best) {
          best = off;
          to = cells[n];
        }
      }
      if (!to && way < 0) to = search;
    } else return;
    e.preventDefault();
    to?.focus();
    if (to !== search) to?.scrollIntoView({ block: "nearest" });
  };
  search.oninput = draw;
  search.onkeydown = (e) => {
    if (e.isComposing) return;
    const first = list.querySelector(".cell");
    if (e.key === "ArrowDown" && first) {
      e.preventDefault();
      first.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Typing may be ahead of KLIPY's answer, so Enter sends no GIF.
      if (tab !== gifTab && first && search.value.trim())
        choose(first, e.shiftKey);
    }
  };
  openPickers.set(view, () => {
    if (!list.isConnected || !view.dialog.open) return openPickers.delete(view);
    // GIF search was just turned off.
    if (tab === gifTab && !gifSearchOffered()) {
      const at = names.indexOf(gifTab);
      names.splice(at, 1);
      tabButtons.splice(at, 1)[0].remove();
      return show("GIFs & stickers");
    }
    if (tab === "Manage") manageEmojis(manage);
    else draw();
  });
  show(tab);
  if (!unicodeEmojis) loadUnicode().then(() => list.isConnected && draw());
  if (tab !== "Manage") search.focus();
}
// Called after every change of the room. The old artwork tells what is new.
function emojiChanged(before) {
  if (before !== meta.assets)
    for (const refresh of [...openPickers.values()]) refresh();
}
const intoMessage = (view) => (value) => {
  insertText(view.box, value);
  if (!view.dialog.open) view.box.focus();
};
const emojiPicker = (view = mainView) =>
  openEmojis({ title: "Emoji", pick: intoMessage(view), view });
const artPicker = (view = mainView) =>
  openEmojis({
    title: tr("Emojis, stickers & GIFs"),
    tab: gifSearchOffered() ? gifTab : "GIFs & stickers",
    pick: intoMessage(view),
    view,
  });
$("smile").onclick = () => emojiPicker();
$("library").onclick = () => artPicker();
$("smile").title = tr("Emojis");
$("smile").setAttribute("aria-label", tr("Emojis"));

/* ---- Making small animated pictures ---- */
// Splits a still WebP into the parts an animation frame needs.
function webpParts(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    parts = [];
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true),
      id = String.fromCharCode(...bytes.subarray(at, at + 4)),
      end = at + 8 + size + (size % 2);
    if (["ALPH", "VP8 ", "VP8L"].includes(id)) {
      const part = new Uint8Array(end - at);
      part.set(bytes.subarray(at, Math.min(end, bytes.length)));
      parts.push(part);
    }
    at = end;
  }
  return parts;
}
// frames: { x, y, w, h, ms, webp } with even x and y. Repeats forever.
function animatedWebp(width, height, frames) {
  const chunk = (id, size) => {
    const b = new Uint8Array(8 + size),
      v = new DataView(b.buffer);
    for (let i = 0; i < 4; i++) b[i] = id.charCodeAt(i);
    v.setUint32(4, size, true);
    return b;
  };
  const put = (b, at, value) => {
    b[at] = value;
    b[at + 1] = value >> 8;
    b[at + 2] = value >> 16;
  };
  const head = chunk("VP8X", 10);
  head[8] = 0x12; // animation and transparency
  put(head, 12, width - 1);
  put(head, 15, height - 1);
  const out = [head, chunk("ANIM", 6)];
  for (const f of frames) {
    const parts = webpParts(f.webp),
      size = parts.reduce((n, p) => n + p.length, 16),
      b = chunk("ANMF", size);
    put(b, 8, f.x / 2);
    put(b, 11, f.y / 2);
    put(b, 14, f.w - 1);
    put(b, 17, f.h - 1);
    put(b, 20, Math.max(1, Math.min(0xffffff, f.ms)));
    b[23] = 2; // replace the area instead of blending
    let at = 24;
    for (const p of parts) {
      b.set(p, at);
      at += p.length;
    }
    out.push(b);
  }
  const riff = chunk("RIFF", 4);
  for (let i = 0; i < 4; i++) riff[8 + i] = "WEBP".charCodeAt(i);
  new DataView(riff.buffer).setUint32(
    4,
    out.reduce((n, b) => n + b.length, 4),
    true,
  );
  return new Blob([riff, ...out], { type: "image/webp" });
}
async function readFrames(file, side, stopped) {
  if (file.size > 20e6) throw Error(tr("Choose a picture under 20 MB."));
  const data = await file.arrayBuffer(),
    b = new Uint8Array(data),
    text = String.fromCharCode(...b.subarray(0, 12));
  const type = text.startsWith("GIF8")
    ? "image/gif"
    : text.startsWith("\x89PNG")
      ? "image/png"
      : text.startsWith("RIFF") && text.endsWith("WEBP")
        ? "image/webp"
        : file.type;
  const unknown = () =>
    Error(tr("This picture could not be read. Try a GIF, WebP, PNG or JPEG."));
  if (!type || !(await ImageDecoder.isTypeSupported(type).catch(() => false)))
    throw unknown();
  const decoder = new ImageDecoder({ data, type, preferAnimation: true });
  try {
    try {
      // In this order: the second one fails while the tracks are unknown.
      await decoder.tracks.ready;
      await decoder.completed;
    } catch {
      throw unknown();
    }
    const count = decoder.tracks.selectedTrack?.frameCount;
    if (!count) throw unknown();
    if (count > 1500)
      throw Error(tr("This animation is too long. Try a shorter one."));
    let canvas,
      width,
      height,
      gap = 38,
      end = 0,
      frames = [];
    for (let i = 0; i < count; i++) {
      if (stopped()) return null;
      const { image } = await decoder
        .decode({ frameIndex: i })
        .catch(() => ({}));
      // A damaged end is no reason to lose the rest.
      if (!image) break;
      const w = image.displayWidth,
        h = image.displayHeight,
        start = i ? end : 0;
      end = start + Math.max(20, (image.duration || 100000) / 1000);
      if (w * h > 40e6) {
        image.close();
        throw Error(tr("This picture is too large."));
      }
      if (frames.length && start - frames.at(-1).start < gap) {
        image.close();
        continue;
      }
      if (!canvas) {
        const scale = Math.min(1, side / Math.max(w, h));
        width = Math.max(1, Math.round(w * scale));
        height = Math.max(1, Math.round(h * scale));
        canvas = new OffscreenCanvas(width, height).getContext("2d", {
          willReadFrequently: true,
        });
        canvas.imageSmoothingQuality = "high";
      }
      canvas.clearRect(0, 0, width, height);
      canvas.drawImage(image, 0, 0, width, height);
      image.close();
      frames.push({ start, data: canvas.getImageData(0, 0, width, height) });
      if (frames.length > 200) {
        gap *= 2;
        frames = spacedFrames(frames, gap);
      }
    }
    if (!frames.length) throw unknown();
    return { width, height, end, frames };
  } finally {
    decoder.close();
  }
}
function spacedFrames(frames, gap) {
  let last = -Infinity;
  return frames.filter((f) => {
    if (f.start - last < gap - 3) return false;
    last = f.start;
    return true;
  });
}
// The changed area between two pictures, or null when they are the same.
function changedArea(a, b) {
  const { width, height } = b,
    p = new Uint32Array(a.data.buffer),
    q = new Uint32Array(b.data.buffer);
  let left = width,
    right = -1,
    top = -1,
    bottom = -1;
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++)
      if (p[i] !== q[i]) {
        if (top < 0) top = y;
        bottom = y;
        if (x < left) left = x;
        if (x > right) right = x;
      }
  if (top < 0) return null;
  left -= left % 2;
  top -= top % 2;
  return { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}
// Tries good settings first, then smaller, coarser and slower ones.
const artPlans = [
  [1, 38, 1],
  [1, 38, 0.82],
  [1, 60, 0.7],
  [1, 80, 0.55],
  [0.85, 100, 0.5],
  [0.72, 120, 0.45],
  [0.6, 140, 0.4],
  [0.5, 180, 0.35],
  [0.4, 240, 0.25],
  [0.28, 350, 0.2],
];
async function encodeArt(source, limit, stopped) {
  const pixels = (w, h) =>
    new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
  const full = pixels(source.width, source.height);
  // Room for base64 and the start of the data URL.
  const most = Math.floor(((limit - 30) * 3) / 4);
  for (const [scale, gap, quality] of artPlans) {
    const width = Math.max(1, Math.round(source.width * scale)),
      height = Math.max(1, Math.round(source.height * scale)),
      small = pixels(width, height),
      out = [];
    small.imageSmoothingQuality = "high";
    let before = null,
      bytes = 50;
    const chosen = spacedFrames(source.frames, gap);
    for (const f of chosen) {
      if (stopped()) return null;
      let data = f.data;
      if (scale < 1) {
        full.putImageData(data, 0, 0);
        small.clearRect(0, 0, width, height);
        small.drawImage(full.canvas, 0, 0, width, height);
        data = small.getImageData(0, 0, width, height);
      }
      const area = before
        ? changedArea(before, data)
        : { x: 0, y: 0, w: width, h: height };
      before = data;
      if (!area) continue;
      const part = pixels(area.w, area.h);
      part.putImageData(data, -area.x, -area.y);
      const blob = await part.canvas.convertToBlob({
        type: "image/webp",
        quality,
      });
      out.push({
        ...area,
        start: f.start,
        webp: new Uint8Array(await blob.arrayBuffer()),
      });
      bytes += blob.size + 24;
      if (bytes > most) break;
    }
    if (bytes > most) continue;
    out.forEach((f, i) => {
      f.ms = Math.round((out[i + 1]?.start ?? source.end) - f.start);
    });
    const src = await blobUrl(
      out.length > 1
        ? animatedWebp(width, height, out)
        : new Blob([out[0].webp], { type: "image/webp" }),
    );
    if (src.length > limit) continue;
    return {
      src,
      width,
      height,
      frames: out.length,
      fps: Math.round((out.length * 10000) / source.end) / 10,
      reduced: scale < 1 || chosen.length < source.frames.length * 0.7,
    };
  }
  throw Error(tr("This animation is too long or detailed. Try a shorter one."));
}

/* ---- Managing ---- */
const artSize = (n) =>
  n < 1e6
    ? Math.max(1, Math.round(n / 1000)) + " KB"
    : (n / 1e6).toFixed(1) + " MB";
// The host counts everything it stores for the room against the limit.
const artUsed = () => new TextEncoder().encode(JSON.stringify(meta)).length;
function manageEmojis(root) {
  // Keep a half-finished upload while someone else changes the list.
  if (!root.childElementCount) {
    root.append(group(root, "artStorage"));
    if (roleOf(me) !== "Reader") uploadForm(group(root, "artUpload"));
    root.append(el("h4", tr("Added to this server")), group(root, "artList"));
  }
  drawStorage(root.querySelector(".artStorage"));
  drawArtList(root.querySelector(".artList"));
}
function drawStorage(root) {
  const used = artUsed(),
    share = Math.min(100, (used / artBudget) * 100),
    bar = el("div", null, "artMeter"),
    count = Object.keys(meta.assets || {}).length;
  bar.setAttribute("role", "meter");
  bar.setAttribute("aria-label", tr("Shared storage used"));
  bar.setAttribute("aria-valuemin", 0);
  bar.setAttribute("aria-valuemax", 100);
  bar.setAttribute("aria-valuenow", Math.round(share));
  bar.classList.toggle("full", share > 90);
  bar.append(el("span"));
  bar.firstChild.style.width = share + "%";
  root.replaceChildren(
    el(
      "small",
      tr(
        "{0} of 6 MB shared storage used · {1}",
        artSize(used),
        tr.count(count, "{0} item", "{0} items"),
      ),
    ),
    bar,
  );
}
function uploadForm(root) {
  const name = el("input"),
    kind = el("select"),
    file = el("input"),
    row = group(root, "artFields"),
    view = el("div", null, "artPreview"),
    info = el("small");
  let turn = 0,
    ready = null;
  name.placeholder = tr("Short name");
  name.setAttribute("aria-label", tr("Short name"));
  name.maxLength = 28;
  for (const [k, { title }] of Object.entries(artKinds))
    kind.add(new Option(title, k));
  kind.setAttribute("aria-label", tr("Kind"));
  file.type = "file";
  file.id = "newArt";
  file.accept = "image/gif,image/webp,image/png,image/apng,image/*";
  file.setAttribute("aria-label", tr("Choose a picture to add"));
  row.append(name, kind);
  info.setAttribute("role", "status");
  info.textContent = tr(
    "Animated GIF, WebP and APNG files stay animated. Sugar shrinks them to fit.",
  );
  root.prepend(el("h4", tr("Add a picture")));
  root.append(file, view, info);
  view.hidden = true;
  const add = button(root, tr("Add to server"), send, "plus");
  add.className = "primary";
  add.disabled = true;
  async function prepare() {
    const mine = ++turn,
      stopped = () => mine !== turn || !root.isConnected;
    ready = null;
    add.disabled = true;
    view.hidden = true;
    const picked = file.files[0];
    if (!picked) return;
    if (!name.value.trim())
      name.value = picked.name
        .replace(/\.[^.]*$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 28);
    info.textContent = tr("Preparing…");
    const { side, limit } = artKinds[kind.value];
    try {
      const source = await readFrames(picked, side, stopped);
      if (stopped()) return;
      const art = await encodeArt(source, limit, stopped);
      if (stopped()) return;
      ready = { ...art, kind: kind.value };
      drawView();
      add.disabled = false;
    } catch (e) {
      if (!stopped()) info.textContent = e.message;
    }
  }
  function drawView() {
    const label = ":" + (name.value.trim() || "name") + ":",
      art = { kind: ready.kind, src: ready.src, moving: ready.frames > 1 };
    const line = el("p");
    // An emoji is shown the way it looks in a message and on its own.
    if (ready.kind === "emoji")
      line.append(tr("In a message "), artImage("preview", art), " ");
    const large = el("p", null, ready.kind === "emoji" ? "jumbo" : "");
    large.append(artImage("preview", art));
    view.replaceChildren(large, ...(ready.kind === "emoji" ? [line] : []));
    for (const img of view.querySelectorAll("img")) img.title = label;
    view.hidden = false;
    info.textContent =
      artSize(ready.src.length) +
      " · " +
      ready.width +
      "×" +
      ready.height +
      (ready.frames > 1
        ? tr(" · {0} frames, {1} per second", ready.frames, ready.fps)
        : tr(" · still picture")) +
      (ready.reduced ? tr(" · reduced to fit") : "");
  }
  file.onchange = kind.onchange = prepare;
  name.oninput = () => name.setCustomValidity("");
  name.onkeydown = (e) => {
    if (e.key === "Enter" && ready) send();
  };
  function send() {
    const key = name.value.trim().toLowerCase(),
      problem = nameProblem(key);
    if (problem) {
      name.setCustomValidity(problem);
      return name.reportValidity();
    }
    if (!ready) return;
    if (artUsed() + ready.src.length + 200 > artBudget)
      return (info.textContent = tr(
        "Not enough shared storage. Delete something first.",
      ));
    api.send({ type: "asset", key, kind: ready.kind, value: ready.src });
    turn++;
    ready = null;
    add.disabled = true;
    name.value = file.value = "";
    view.hidden = true;
    info.textContent = tr("Sent :{0}: to the server.", key);
  }
}
function nameProblem(key) {
  if (!/^[a-z0-9_-]{1,28}$/.test(key))
    return tr("Use up to 28 letters a-z, numbers, dashes or underscores.");
  if (Object.hasOwn(meta.assets || {}, key) || builtinArt.includes(key))
    return tr("This name is already used.");
  return "";
}
function drawArtList(root) {
  // Someone else's change must not interrupt typing a new name.
  if (root.querySelector("input")) return;
  const names = artNames().filter((n) => !artOf(n).builtin);
  root.replaceChildren();
  if (!names.length) root.append(el("p", tr("Nothing added yet.")));
  for (const name of names) {
    const art = artOf(name),
      row = el("div", null, "artRow"),
      text = el("div"),
      mine = art.by === me;
    text.append(
      el("b", ":" + name + ":"),
      el(
        "small",
        artKinds[art.kind].title +
          " · " +
          artSize(art.src.length) +
          " · " +
          (mine
            ? tr("Added by you")
            : art.by
              ? tr(
                  "Added by {0}",
                  member(art.by)?.name || art.adder || "someone",
                )
              : tr("Added before names were recorded")),
      ),
    );
    row.append(artImage(name, art, "rowArt"), text);
    root.append(row);
    if (!hostHas("emoji") || roleOf(me) === "Reader" || !(mine || manager()))
      continue;
    const tool = (title, i, fn) => {
      const b = button(row, "", fn, i);
      b.title = title;
      b.setAttribute("aria-label", title + " :" + name + ":");
      return b;
    };
    tool(tr("Rename"), "pencil", () => {
      const field = el("input");
      field.value = name;
      field.maxLength = 28;
      field.setAttribute("aria-label", tr("New name for :{0}:", name));
      field.oninput = () => field.setCustomValidity("");
      const finish = (save) => {
        const key = field.value.trim().toLowerCase();
        if (save && key !== name) {
          const problem = nameProblem(key);
          if (problem) {
            field.setCustomValidity(problem);
            return field.reportValidity();
          }
          api.send({ type: "assetRename", key: name, value: key });
        }
        field.remove();
        drawArtList(root);
      };
      field.onkeydown = (e) => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === "Enter");
      };
      text.replaceChildren(
        field,
        el(
          "small",
          tr("Older messages with :{0}: will show it as text.", name),
        ),
      );
      for (const b of row.querySelectorAll("button")) b.remove();
      button(row, tr("Save"), () => finish(true));
      button(row, tr("Cancel"), () => finish(false));
      field.select();
    });
    let sure = false;
    const remove = tool(tr("Delete"), "x", () => {
      if (sure) return api.send({ type: "assetDelete", key: name });
      sure = true;
      remove.replaceChildren(tr("Delete for everyone?"));
      remove.classList.add("danger");
      setTimeout(() => {
        if (!remove.isConnected) return;
        sure = false;
        remove.classList.remove("danger");
        remove.replaceChildren();
        icon(remove, "x");
      }, 5000);
    });
  }
  if (!hostHas("emoji"))
    root.append(
      el(
        "small",
        tr("The host needs a newer Sugar version to rename or delete these."),
      ),
    );
}

/* ---- :name suggestions while typing ---- */
const emojiMenu = el("div");
emojiMenu.id = "emojiSuggest";
emojiMenu.popover = "manual";
emojiMenu.setAttribute("role", "listbox");
emojiMenu.setAttribute("aria-label", tr("Emoji suggestions"));
document.body.append(emojiMenu);
let emojiTyping = null;
const suggestable =
  "#message, #partyText, #dmText, #content textarea[maxlength='4000']";
function endSuggest() {
  if (!emojiTyping) return;
  for (const a of ["aria-controls", "aria-activedescendant"])
    emojiTyping.box.removeAttribute(a);
  emojiTyping = null;
  if (emojiMenu.matches(":popover-open")) emojiMenu.hidePopover();
}
function suggestFor(box) {
  const at = box.selectionStart;
  if (at !== box.selectionEnd) return endSuggest();
  const before = box.value.slice(Math.max(0, at - 44), at);
  // A finished :name: of a normal emoji turns into the emoji itself.
  const done = /(?:^|[^\w:]):([a-z0-9_+-]{2,40}):$/.exec(before)?.[1];
  if (done && !artOf(done)) {
    const hit = allUnicode().find((e) => e.names.includes(done));
    if (hit) {
      endSuggest();
      box.setRangeText(tonedEmoji(hit.value), at - done.length - 2, at, "end");
      return;
    }
  }
  const word = /(?:^|[^\w:]):([a-zA-Z0-9_+-]{2,28})$/.exec(before)?.[1];
  if (!word) return endSuggest();
  if (!unicodeEmojis)
    loadUnicode().then(
      () => box.ownerDocument.activeElement === box && suggestFor(box),
    );
  const found = findEmojis(word, { limit: 8 });
  if (!found.length) return endSuggest();
  emojiTyping = { box, found, from: at - word.length - 1, index: 0 };
  emojiMenu.replaceChildren(
    ...found.map((e, i) => {
      const row = el("div");
      row.id = "emojiSuggest" + i;
      row.setAttribute("role", "option");
      row.append(
        e.art
          ? artImage(e.names[0], e.art, "rowArt")
          : el("span", tonedEmoji(e.value), "rowArt"),
        el("span", ":" + e.names[0] + ":"),
      );
      if (e.art) row.append(el("small", artKinds[e.art.kind].title));
      // Keeps the focus and the caret in the message.
      row.onmousedown = (event) => event.preventDefault();
      row.onmousemove = () => markSuggestion(i);
      row.onclick = () => acceptSuggestion(i);
      return row;
    }),
  );
  // Only the open dialog can be clicked, so its suggestions go inside it.
  const home = box.closest("dialog") || box.ownerDocument.body;
  if (emojiMenu.parentNode !== home) home.append(emojiMenu);
  if (!emojiMenu.matches(":popover-open")) emojiMenu.showPopover();
  const r = box.getBoundingClientRect();
  emojiMenu.style.left =
    Math.max(
      8,
      Math.min(
        r.left,
        box.ownerDocument.defaultView.innerWidth - emojiMenu.offsetWidth - 8,
      ),
    ) + "px";
  const above = r.top - emojiMenu.offsetHeight - 8;
  emojiMenu.style.top = (above > 0 ? above : r.bottom + 8) + "px";
  box.setAttribute("aria-controls", emojiMenu.id);
  markSuggestion(0);
}
function markSuggestion(i) {
  emojiTyping.index = i;
  [...emojiMenu.children].forEach((row, n) =>
    row.setAttribute("aria-selected", String(n === i)),
  );
  emojiTyping.box.setAttribute("aria-activedescendant", "emojiSuggest" + i);
}
function acceptSuggestion(i) {
  const { box, found, from } = emojiTyping,
    value = found[i].art ? found[i].value : tonedEmoji(found[i].value);
  endSuggest();
  usedEmoji(value);
  insertText(box, value + " ", from);
  box.focus();
}
// Everything here that listens to a whole page.
function watchPage(page) {
  page.addEventListener("mouseover", (e) => hoverArt(e.target));
  page.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) hoverArt(e.target);
  });
  page.addEventListener("input", (e) => {
    if (e.target.matches?.(suggestable) && !e.isComposing) suggestFor(e.target);
  });
  page.addEventListener("selectionchange", () => {
    if (emojiTyping?.box.ownerDocument !== page) return;
    const { box, from } = emojiTyping;
    if (
      page.activeElement !== box ||
      box.selectionStart <= from ||
      /\s/.test(box.value.slice(from, box.selectionStart))
    )
      endSuggest();
  });
  page.addEventListener("focusout", (e) => {
    // Switching to another window keeps the message focused.
    if (e.target === emojiTyping?.box && page.activeElement !== e.target)
      endSuggest();
  });
  // Only takes keys while the suggestions are open.
  page.addEventListener("keydown", suggestKeys, true);
}
function suggestKeys(e) {
  if (!emojiTyping || e.target !== emojiTyping.box || e.isComposing) return;
  if (!emojiMenu.matches(":popover-open") || e.ctrlKey || e.altKey) return;
  const n = emojiTyping.found.length;
  if (e.key === "ArrowDown") markSuggestion((emojiTyping.index + 1) % n);
  else if (e.key === "ArrowUp") markSuggestion((emojiTyping.index + n - 1) % n);
  else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab")
    acceptSuggestion(emojiTyping.index);
  else if (e.key === "Escape") endSuggest();
  else return;
  e.preventDefault();
  e.stopPropagation();
}
watchPage(document);
$("modal").addEventListener("close", endSuggest);
// The page of a closed window takes everything in it along, so move out first.
function leavePage(page) {
  showTip(null);
  if (emojiTyping?.box.ownerDocument === page) endSuggest();
  for (const node of [reactionTip, emojiMenu])
    if (node.ownerDocument === page) document.body.append(node);
  hiddenPages.delete(page);
  hoveredArt = [];
}

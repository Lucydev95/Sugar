"use strict";
// Notification rules, desktop alerts and mention suggestions.

/* ---- Settings, kept on this device for each server ---- */
const levelNames = {
  all: tr("All messages"),
  sound: tr("@mentions, and a sound for other messages"),
  mentions: tr("Only @mentions"),
  none: tr("Nothing"),
};
let alertPrefs,
  windowFocused = document.hasFocus();
function alertSettings() {
  if (alertPrefs?.owner === me) return alertPrefs;
  let saved = {};
  try {
    saved = JSON.parse(localStorage["notify." + me] || "{}") || {};
  } catch {}
  const level = (v) => Object.hasOwn(levelNames, v);
  const names = Object.create(null);
  for (const [name, c] of Object.entries(saved.channels || {}))
    names[name] = {
      level: level(c?.level) ? c.level : "",
      // A time, or -1 until turned back on.
      mute: Number.isFinite(c?.mute) ? c.mute : 0,
    };
  return (alertPrefs = {
    owner: me,
    level: level(saved.level) ? saved.level : "sound",
    dm: saved.dm !== false,
    preview: saved.preview !== false,
    channels: names,
  });
}
function saveAlertSettings() {
  const { level, dm, preview, channels: names } = alertSettings();
  for (const [name, c] of Object.entries(names))
    if (!c.level && !channelMuted(name)) delete names[name];
  try {
    localStorage["notify." + me] = JSON.stringify({
      level,
      dm,
      preview,
      channels: names,
    });
  } catch {
    notice(tr("Local storage full. Notification settings were not saved."));
  }
  tabs();
}
function channelMuted(name) {
  const until = alertSettings().channels[name]?.mute || 0;
  return until < 0 || until > Date.now();
}
const alertLevel = (name) => {
  const s = alertSettings();
  return s.channels[name]?.level || s.level;
};
let unmuteTimer;
// Draws the channel list again when the next timed mute ends.
function watchMutes() {
  clearTimeout(unmuteTimer);
  const next = Object.values(alertSettings().channels)
    .map((c) => c.mute)
    .filter((t) => t > Date.now());
  if (next.length)
    unmuteTimer = setTimeout(
      () => me && tabs(),
      Math.min(Math.min(...next) - Date.now() + 50, 2 ** 31 - 1),
    );
}

/* ---- Mentions ---- */
const wordEdge = "[\\p{L}\\p{N}_]";
let namePattern, nameSource, nameCount;
// Longer names come first, so "@Nova Star" is not taken for Nova.
function mentionPattern() {
  if (nameSource === users && nameCount === seen.size) return namePattern;
  const names = new Set(["everyone", "here"]);
  // Both ways, because "İ" in lower case is no longer the same letter.
  for (const name of [
    ...users.map((u) => u.name),
    ...posts.map((m) => m.name),
    $("nickname").value.trim(),
  ])
    if (name) names.add(name).add(name.toLowerCase());
  nameSource = users;
  nameCount = seen.size;
  const list = [...names]
    .sort((a, b) => b.length - a.length)
    .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return (namePattern = new RegExp(
    `(?<!${wordEdge})@(${list.join("|")})(?!${wordEdge})`,
    "giu",
  ));
}
// Only the owner and moderators can call everyone. The host marks their posts, which
// still counts when the author is offline. Direct copies are judged by the author's role.
const callsAll = (m) =>
  (m.type === "post" && m.all === true) ||
  ["Moderator", "Owner"].includes(roleOf(m.from));
function mentionsIn(text, m) {
  const mine = (member(me)?.name || $("nickname").value.trim()).toLowerCase(),
    found = [];
  if (!text.includes("@")) return found;
  for (const hit of text.matchAll(mentionPattern())) {
    const name = hit[1].toLowerCase(),
      group = name === "everyone" || name === "here";
    if (group && !callsAll(m)) continue;
    found.push({
      start: hit.index,
      end: hit.index + hit[0].length,
      kind: group ? name : name === mine ? "me" : "other",
    });
  }
  return found;
}
function mentionKind(m) {
  if (m.from === me) return "";
  const kinds = mentionsIn(visibleText(m), m).map((f) => f.kind);
  return ["me", "everyone", "here"].find((k) => kinds.includes(k)) || "";
}
// Works on finished text nodes, so custom emoji and other content stay as they are.
function markMentions(root, m) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT),
    nodes = [];
  while (walk.nextNode()) nodes.push(walk.currentNode);
  for (const node of nodes) {
    const found = mentionsIn(node.data, m);
    if (!found.length) continue;
    const parts = [];
    let from = 0;
    for (const { start, end, kind } of found) {
      parts.push(
        node.data.slice(from, start),
        el(
          "span",
          node.data.slice(start, end),
          "mention" + (kind === "other" ? "" : " toMe"),
        ),
      );
      from = end;
    }
    node.replaceWith(...parts, node.data.slice(from));
  }
}

/* ---- Rules ---- */
const quietMode = () =>
  typeof myPresence === "function" ? myPresence() : "online";
// Decides about sounds, and with `card` about alerts on the screen. isReading and
// isReadingPrivate also know the chat window.
function shouldNotify(kind, info = {}, card = false) {
  const { channel: name, party, from, message } = info;
  if (quietMode() === "dnd") return false;
  if (!me) return true;
  if (kind === "dm") return alertSettings().dm && !isReadingPrivate(from);
  if (kind !== "message" && kind !== "mention") return true;
  if (from === me) return false;
  // The rules are for channels.
  if (party) return true;
  if (name && (channelMuted(name) || isReading(name))) return false;
  const level = alertLevel(name);
  if (level === "none" || level === "all") return level === "all";
  const how = message ? mentionKind(message) : kind === "mention" && "me";
  // @here is for people who are around.
  if (how && (how !== "here" || quietMode() === "online")) return true;
  return level === "sound" && !card;
}
const announce = (m) =>
  alertUser({
    kind: mentionsMe(m) ? "mention" : "message",
    title: tr("{0} in #{1}", m.name, m.channel),
    body: withoutGif(visibleText(m)),
    channel: m.channel,
    from: m.from,
    message: m,
    onClick: () => pastPosts.show(m),
  });

/* ---- Alerts ---- */
// The first alert of a conversation shows at once. Those that follow within a few
// seconds are counted and shown together.
const bursts = new Map(),
  alertClicks = new Map();
let alertCount = 0,
  recentAlerts = [];
// With `card`, the caller already shows its own card inside Sugar.
function alertUser({
  kind,
  title,
  body = "",
  channel: name,
  from,
  message,
  onClick,
  card,
}) {
  const s = me ? alertSettings() : { preview: true };
  const quiet = quietMode() === "dnd";
  if (
    quiet
      ? kind !== "event"
      : !shouldNotify(kind, { channel: name, from, message }, true)
  )
    return false;
  if (card && (windowFocused || quiet)) return true;
  if (!s.preview && ["message", "mention", "dm"].includes(kind))
    body = kind === "mention" ? tr("You were mentioned") : "";
  const unread = !!message && pendingPosts.has(keyOf(message));
  const item = {
    kind,
    title: String(title),
    body: String(body).replace(/\s+/g, " ").slice(0, 240),
    place: name ? "#" + name : "",
    onClick,
    // Reminders stay inside Sugar during Do Not Disturb.
    inside: quiet,
    card,
    // Whether it is still news when the alerts of a burst are shown together.
    fresh: () =>
      kind === "dm"
        ? !!book[from]?.unread && shouldNotify(kind, { from }, true)
        : !["message", "mention"].includes(kind) ||
          !message ||
          ((!unread || pendingPosts.has(keyOf(message))) &&
            shouldNotify(kind, { channel: name, from, message }, true)),
  };
  const group = [kind, name || from || title].join(" ");
  item.group = group;
  if (bursts.has(group)) {
    const b = bursts.get(group);
    b.count++;
    b.latest = item;
    return true;
  }
  recentAlerts = recentAlerts.filter((t) => Date.now() - t < 15000);
  if (recentAlerts.length >= 5 && kind !== "event") {
    const rest = {
      ...item,
      group: "many",
      place: "",
      kind: "many",
      card: false,
    };
    if (bursts.has("many")) {
      bursts.get("many").count++;
      bursts.get("many").latest = rest;
    } else holdBurst("many", rest, 1);
    return true;
  }
  holdBurst(group, item, 0);
  showAlert(item);
  return true;
}
function holdBurst(group, latest, count, delay = 6000) {
  const b = { count, latest };
  bursts.set(group, b);
  b.timer = setTimeout(() => {
    bursts.delete(group);
    if (!b.count || !me || !b.latest.fresh()) return;
    const { kind, place, title, body } = b.latest;
    const what =
      kind === "many"
        ? tr("new notifications")
        : kind === "mention"
          ? tr("new mentions")
          : kind === "event" || kind === "invite"
            ? tr("more notifications")
            : tr("new messages");
    showAlert(
      b.count === 1 && kind !== "many"
        ? b.latest
        : {
            ...b.latest,
            title: b.count + " " + what + (place ? tr(" in {0}", place) : ""),
            body: body ? title + ": " + body : title,
            onClick: kind === "many" ? () => openInbox() : b.latest.onClick,
          },
    );
    holdBurst(group, null, 0, Math.min(delay * 2, 60000));
  }, delay);
}
async function showAlert(item) {
  recentAlerts.push(Date.now());
  if (windowFocused || item.inside) return alertCard(item);
  const id = ++alertCount;
  alertClicks.set(id, item.onClick);
  if (alertClicks.size > 30)
    alertClicks.delete(alertClicks.keys().next().value);
  const session = me;
  const shown = await api
    .alert({ id, group: item.group, title: item.title, body: item.body })
    .catch(() => false);
  if (!shown && session === me && !item.card) alertCard(item);
}
api.onAlertClick((id) => {
  const open = alertClicks.get(id);
  alertClicks.delete(id);
  if (me) open?.();
});
api.onFocus((focused) => {
  if (focused === windowFocused) return;
  windowFocused = focused;
  if (!focused) return;
  // Everything is visible in Sugar now.
  dropBursts();
  api.clearAlerts();
  for (const card of alertCards.children) card.arm();
});
function dropBursts() {
  for (const b of bursts.values()) clearTimeout(b.timer);
  bursts.clear();
}

/* ---- Alerts inside Sugar ---- */
const alertCards = el("div");
alertCards.id = "alerts";
alertCards.popover = "manual";
alertCards.setAttribute("role", "status");
document.body.append(alertCards);
// Only the open dialog can be clicked, so the cards have to be inside it.
function placeCards() {
  const home = $("modal").open ? $("modal") : document.body;
  if (alertCards.parentNode !== home) home.append(alertCards);
  if (alertCards.matches(":popover-open")) alertCards.hidePopover();
  if (!alertCards.children.length) return;
  besideMessages();
  alertCards.showPopover();
}
new MutationObserver(placeCards).observe($("modal"), {
  attributes: true,
  attributeFilter: ["open"],
});
// What the cards were about is on screen now.
function dropCards(kind) {
  for (const card of [...alertCards.children])
    if (card.dataset.kind === kind) card.drop();
}
function alertCard({ kind, title, body, onClick }) {
  while (alertCards.children.length > 2) alertCards.firstChild.remove();
  const card = el("div", null, "alertCard");
  card.dataset.kind = kind;
  const drop = (card.drop = () => {
    clearTimeout(card.timer);
    card.remove();
    placeCards();
  });
  const open = button(card, "", () => {
    drop();
    onClick?.();
  });
  open.className = "alertOpen";
  open.append(el("b", title));
  if (body) open.append(smallEmojis(el("span", body)));
  const x = button(card, "", drop, "x");
  x.title = tr("Dismiss");
  x.setAttribute("aria-label", tr("Dismiss"));
  // Wait for the person to come back before it disappears.
  card.arm = () => {
    clearTimeout(card.timer);
    card.timer = setTimeout(drop, 7000);
  };
  if (windowFocused) card.arm();
  card.onpointerenter = () => clearTimeout(card.timer);
  card.onpointerleave = () => card.arm();
  alertCards.append(card);
  placeCards();
}
function resetFind() {
  dropBursts();
  alertClicks.clear();
  recentAlerts = [];
  alertPrefs = nameSource = null;
  clearTimeout(unmuteTimer);
  for (const card of alertCards.children) clearTimeout(card.timer);
  alertCards.replaceChildren();
  placeCards();
  api.clearAlerts();
  mentions.close();
  pastPosts.reset();
}
// A channel got a new name, or is gone when there is none.
function findMoved(from, to) {
  const names = alertSettings().channels;
  if (names[from]) {
    if (to) names[to] = names[from];
    delete names[from];
    saveAlertSettings();
  }
  if (to) moveBookmarks(from, to);
}

/* ---- Notification settings ---- */
function muteText(name) {
  const until = alertSettings().channels[name].mute;
  if (until < 0) return tr("Muted until you turn it back on");
  const date = new Date(until),
    day = date.toDateString() !== new Date().toDateString();
  return tr(
    "Muted until {0}",
    date.toLocaleString(tr.locale, {
      ...(day && { weekday: "short" }),
      hour: "2-digit",
      minute: "2-digit",
    }),
  );
}
// Called for each row of the channel list.
function notifyMark(b, name) {
  channelMenu.attach(b, "text", name);
  const off = channelMuted(name);
  if (off) {
    b.classList.add("silenced");
    const mark = el("img", null, "muteMark");
    mark.src = "icons/bell-off.svg";
    mark.alt = muteText(name);
    mark.title = mark.alt;
    b.append(mark);
  }
  if (name === channels.at(-1)) {
    const here = !!channel && channelMuted(channel),
      bell = $("notifications");
    bell.querySelector("img").src =
      "icons/bell" + (here ? "-off" : "") + ".svg";
    bell.title = here
      ? tr("Notifications · #{0} is muted", channel)
      : tr("Notifications");
    bell.setAttribute("aria-label", bell.title);
    watchMutes();
  }
}
function openNotifications(name = channel) {
  const root = modal(tr("Notifications"));
  $("modal").className = "wide";
  notificationRules(root, name);
  button(
    root.firstChild,
    tr("Sounds"),
    () => {
      settings();
      $("alertsTab").click();
    },
    "volume-2",
  ).id = "openSounds";
}
// These apply at once. Also shown in Settings, beside the sounds.
function notificationRules(parent, name = channel) {
  const page = group(parent, "notifyPage"),
    root = group(page, "notifyRules"),
    s = alertSettings();
  function draw(focus) {
    root.replaceChildren();
    fields();
    if (focus) $(focus)?.focus();
  }
  // Focus survives drawing the rules again.
  const again = (id) => {
    saveAlertSettings();
    draw(id);
  };
  function fields() {
    if (quietMode() === "dnd")
      root.append(
        el(
          "p",
          tr(
            "Do Not Disturb is on. Only event reminders show, inside Sugar and without a sound.",
          ),
          "notifyHint",
        ),
      );
    if (channels.includes(name)) {
      const own = (s.channels[name] ??= { level: "", mute: 0 });
      root.append(el("h4", "#" + name));
      const pick = selectField(
        root,
        "level",
        tr("Notify me about"),
        [
          ["", tr("Server setting · {0}", levelNames[s.level])],
          ...Object.entries(levelNames),
        ],
        own,
      );
      pick.id = "channelLevel";
      pick.onchange = () => {
        own.level = pick.value;
        s.channels[name] = own;
        again("channelLevel");
      };
      const row = group(root, "muteRow");
      if (channelMuted(name)) {
        row.append(el("span", muteText(name)));
        button(
          row,
          tr("Unmute"),
          () => {
            own.mute = 0;
            again("muteHour");
          },
          "bell",
        ).id = "unmute";
      } else {
        for (const [title, id, time] of [
          [tr("Mute 1 hour"), "muteHour", 3600000],
          [tr("8 hours"), "muteDay", 8 * 3600000],
          [tr("Until I turn it back on"), "muteAlways", 0],
        ])
          button(row, title, () => {
            own.mute = time ? Date.now() + time : -1;
            // Saving another choice drops a channel without rules of its own.
            s.channels[name] = own;
            again("unmute");
          }).id = id;
      }
      root.append(
        el(
          "small",
          tr(
            "A muted channel still counts unread messages, without alerts or sounds.",
          ),
        ),
      );
    }
    root.append(el("h4", tr("This server")));
    const base = selectField(
      root,
      "level",
      tr("Notify me about"),
      Object.entries(levelNames),
      s,
    );
    base.id = "serverLevel";
    base.onchange = () => {
      s.level = base.value;
      again("serverLevel");
    };
    const switches = group(root, "switches");
    for (const [key, title] of [
      ["dm", tr("Private messages")],
      ["preview", tr("Show message text in notifications")],
    ])
      toggle(switches, key, title, s).addEventListener(
        "change",
        saveAlertSettings,
      );
    const others = channels.filter(
      (n) => n !== name && (s.channels[n]?.level || channelMuted(n)),
    );
    if (others.length) {
      root.append(el("h4", tr("Channels with their own setting")));
      for (const n of others) {
        const b = button(root, "#" + n, () => {
          name = n;
          draw("channelLevel");
        });
        b.className = "notifyChannel";
        b.append(
          el(
            "small",
            channelMuted(n) ? muteText(n) : levelNames[s.channels[n].level],
          ),
        );
      }
    }
  }
  draw();
  page.append(
    el(
      "small",
      tr(
        "Right-click a channel to mute it or change its settings. Desktop notifications appear while Sugar is in the background or the tray. These settings stay on this device.",
      ),
    ),
  );
  button(
    page,
    tr("Send a test notification"),
    async (e) => {
      const b = e.currentTarget;
      const shown = await api
        .alert({
          id: 0,
          group: "test",
          title: tr("Sugar notifications work"),
          body: tr("This is how new messages will appear."),
        })
        .catch(() => false);
      b.textContent = shown
        ? tr(
            "Sent. Nothing visible? Check your system's notification settings.",
          )
        : tr("This computer does not support desktop notifications");
    },
    "bell",
  ).id = "testAlert";
}
$("notifications").onclick = () => openNotifications();

/* ---- Suggestions while typing @ ---- */
// `channelOf` tells which channel the box writes to.
function mentionBox(box, channelOf) {
  const suggestions = el("div");
  suggestions.id = "mentionList";
  suggestions.setAttribute("role", "listbox");
  suggestions.setAttribute("aria-label", tr("People to mention"));
  suggestions.hidden = true;
  box.parentElement.append(suggestions);
  box.setAttribute("aria-autocomplete", "list");
  box.setAttribute("aria-controls", "mentionList");
  let tagStart = -1,
    tagDone = -1;
  function closeSuggestions() {
    suggestions.hidden = true;
    suggestions.replaceChildren();
    box.removeAttribute("aria-activedescendant");
  }
  function candidates(query) {
    const list = [],
      names = new Set();
    const add = (name, u, note) => {
      const low = name.toLowerCase();
      if (
        names.has(low) ||
        !(
          low.startsWith(query) ||
          low.split(/\s+/).some((w) => w.startsWith(query))
        )
      )
        return;
      names.add(low);
      list.push({ name, u, note, first: low.startsWith(query) });
    };
    for (const u of users)
      if (u.id !== me && serverAdmin.canView(channelOf(), u.id))
        add(u.name, u, "");
    if (manager()) {
      add("everyone", null, tr("Everyone who can read this channel"));
      add("here", null, tr("Everyone who is active now"));
    }
    for (let i = posts.length - 1; i >= 0; i--) {
      const m = posts[i];
      if (m.from !== me && !member(m.from) && m.name)
        add(m.name, m, tr("Offline"));
    }
    return list.sort((a, b) => b.first - a.first).slice(0, 8);
  }
  function suggest() {
    const at = box.selectionStart;
    const typed =
      box.selectionEnd === at &&
      /(?:^|[^\p{L}\p{N}_])@([^\n@]{0,32})$/u.exec(box.value.slice(0, at));
    if (!typed) {
      tagDone = -1;
      return closeSuggestions();
    }
    tagStart = at - typed[1].length - 1;
    const query = typed[1].toLowerCase();
    // Finished names need a letter more before a longer one is offered.
    const finished =
      query.endsWith(" ") &&
      users.some((u) => u.name.toLowerCase() === query.trimEnd());
    const list =
      tagDone === tagStart || finished || /^\s/.test(query)
        ? []
        : candidates(query);
    if (!list.length) return closeSuggestions();
    suggestions.replaceChildren();
    for (const [i, c] of list.entries()) {
      const row = el("div", null, "suggestion");
      row.id = "suggestion" + i;
      row.setAttribute("role", "option");
      row.append(
        c.u ? portrait(c.u) : el("span", "@", "avatar"),
        el("b", (c.u ? "" : "@") + c.name),
      );
      if (c.note) row.append(el("small", c.note));
      row.name = c.name;
      // Keep the focus in the message.
      row.onpointerdown = (e) => e.preventDefault();
      row.onclick = () => pickSuggestion(row);
      row.onpointermove = () => chooseSuggestion(i);
      suggestions.append(row);
    }
    suggestions.hidden = false;
    chooseSuggestion(0);
  }
  function chooseSuggestion(n) {
    for (const [i, row] of [...suggestions.children].entries())
      row.setAttribute("aria-selected", String(i === n));
    suggestions.children[n].scrollIntoView({ block: "nearest" });
    box.setAttribute("aria-activedescendant", "suggestion" + n);
  }
  function pickSuggestion(row) {
    const end = box.selectionStart,
      tag = "@" + row.name + (/^\s/.test(box.value.slice(end)) ? "" : " ");
    if (box.value.length - (end - tagStart) + tag.length > box.maxLength)
      return notice(tr("Message is too long"));
    box.setRangeText(tag, tagStart, end, "end");
    tagDone = tagStart;
    closeSuggestions();
    box.focus();
  }
  box.addEventListener("input", suggest);
  box.addEventListener("click", suggest);
  box.addEventListener("blur", closeSuggestions);
  box.addEventListener("keyup", (e) => {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) suggest();
  });
  box.addEventListener(
    "keydown",
    (e) => {
      if (suggestions.hidden || e.isComposing) return;
      const rows = [...suggestions.children],
        now = rows.findIndex((r) => r.getAttribute("aria-selected") === "true");
      // Nothing is left to complete, so Enter sends.
      if (
        e.key === "Enter" &&
        box.value.slice(tagStart + 1, box.selectionStart).toLowerCase() ===
          rows[now].name.toLowerCase()
      )
        return closeSuggestions();
      if (e.key === "ArrowDown") chooseSuggestion((now + 1) % rows.length);
      else if (e.key === "ArrowUp")
        chooseSuggestion((now + rows.length - 1) % rows.length);
      else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab")
        pickSuggestion(rows[now]);
      else if (e.key === "Escape") {
        tagDone = tagStart;
        closeSuggestions();
      } else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  return { close: closeSuggestions };
}
const mentions = mentionBox($("message"), () => channel);

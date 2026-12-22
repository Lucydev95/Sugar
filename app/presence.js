"use strict";
// Online, idle, do not disturb and invisible. The host hides invisible members.
// This side also closes every direct connection, because those would reveal them.
const presenceStates = {
  online: ["Online", "Idle is shown after 10 minutes away from this computer."],
  idle: ["Idle", "Shown as away until you change it."],
  dnd: ["Do Not Disturb", "Messages still arrive, without alerts."],
  invisible: ["Invisible", "Others see you as offline."],
};
let presenceMode = "online",
  presenceUntil = 0,
  presenceAway = false,
  presenceSent = "",
  // What the host last told everyone.
  presenceShown = "",
  presenceTimer;
const presenceWaiting = new Set();

/* saved per server identity */
function presenceStore() {
  try {
    const all = JSON.parse(localStorage.sugarPresence || "{}");
    return all && typeof all === "object" && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}
function presenceSaved(id, all = presenceStore()) {
  const { mode, until = 0 } = all[id] || {};
  if (
    !Object.hasOwn(presenceStates, mode || "") ||
    (until && until <= Date.now())
  )
    return { mode: "online", until: 0 };
  return { mode, until: Number(until) || 0 };
}
// Sent along when connecting, so nobody sees a wrong status first.
function presenceBook() {
  const all = presenceStore();
  return Object.fromEntries(
    Object.keys(all).map((id) => [id, presenceSaved(id, all).mode]),
  );
}

/* state */
const presenceBusy = () => !!(mic || display || camera);
function myPresence() {
  if (presenceMode === "online" && presenceAway && !presenceBusy())
    return "idle";
  // An older host cannot hide anybody.
  if (presenceMode === "invisible" && !hostHas("presence")) return "online";
  return presenceMode;
}
function memberPresence(id) {
  if (id === me) return myPresence() === "invisible" ? "offline" : myPresence();
  const u = member(id);
  if (!u) return "offline";
  return ["idle", "dnd"].includes(u.presence) ? u.presence : "online";
}
const presenceLabel = (id) =>
  presenceStates[memberPresence(id)]?.[0] || "Offline";
const presenceDirect = () =>
  myPresence() !== "invisible" && member(me)?.presence !== "invisible";
function presenceSync() {
  if (!me) return;
  const state = myPresence();
  if (hostHas("presence") && state !== presenceSent) {
    presenceSent = state;
    api.send({ type: "presence", state });
  }
  presenceMe();
  presencePatch(me);
}
function presenceSet(mode, minutes = 0) {
  presenceMode = mode;
  presenceUntil = minutes ? Date.now() + minutes * 60000 : 0;
  const all = presenceStore();
  if (mode === "online") delete all[me];
  else all[me] = { mode, until: presenceUntil };
  localStorage.sugarPresence = JSON.stringify(all);
  presenceStart();
  if (myPresence() === "invisible") {
    for (const p of peers.values()) p.close();
    peers.clear();
    updateMedia();
    roster();
  }
}
function presenceStart() {
  clearTimeout(presenceTimer);
  if (presenceUntil)
    presenceTimer = setTimeout(
      () => presenceSet("online"),
      Math.max(0, presenceUntil - Date.now()),
    );
  presenceAway &&= presenceMode === "online";
  api.idleWatch(!!me && presenceMode === "online").catch(() => {});
  presenceSync();
  activitySync();
  presenceDialog();
}
const inParty = () => !!$("zone").querySelector("[data-party]");
function choosePresence(mode, minutes) {
  if (mode === "invisible" && !hostHas("presence")) return;
  const ends = [
    mic && "leave voice",
    display && "stop sharing your screen",
    camera && "turn your camera off",
    inParty() && "leave the party",
  ].filter(Boolean);
  if (mode !== "invisible" || !ends.length) return presenceSet(mode, minutes);
  const c = modal("Go invisible?");
  c.append(
    el(
      "p",
      "Others would notice you there, so you will " +
        ends.join(", ").replace(/, ([^,]+)$/, " and $1") +
        ".",
    ),
  );
  button(c, "Go invisible", () => {
    stopMedia();
    presenceSet("invisible");
    openPresence();
  }).className = "primary";
  button(c, "Cancel", openPresence);
}

/* things that only work while others can see you */
function presenceSettled() {
  return new Promise((done) => {
    const check = () => {
      if (me && !presenceDirect()) return;
      presenceWaiting.delete(check);
      clearTimeout(limit);
      done(!!me);
    };
    const limit = setTimeout(() => {
      presenceWaiting.delete(check);
      done(false);
    }, 10000);
    presenceWaiting.add(check);
    check();
  });
}
function askVisible(what) {
  if (presenceDirect()) return Promise.resolve(true);
  return new Promise((done) => {
    const c = modal("You are invisible");
    c.append(
      el(
        "p",
        "To " +
          what +
          ", others have to see you. Your status changes to Online for everyone on this server.",
      ),
    );
    button(c, "Appear online and " + what, () => {
      cleanup = () => {};
      $("modal").close();
      presenceSet("online");
      presenceSettled().then(done);
    }).className = "primary";
    button(c, "Stay invisible", () => $("modal").close());
    cleanup = () => done(false);
  });
}
const directNote =
  "Private messages, files and friend requests go directly between two computers, which would show that you are here. They are unavailable while you are invisible.";
function gatePresence() {
  for (const [name, what] of [
    ["joinVoice", "join voice"],
    ["openPicker", "share your screen"],
    ["goLive", "go live"],
    ["startShare", "share your screen"],
    ["cameraOn", "turn on your camera"],
  ]) {
    const run = window[name];
    window[name] = (...args) =>
      presenceDirect()
        ? run(...args)
        : askVisible(what).then((ok) => ok && run(...args));
  }
  const files = shareFiles;
  window.shareFiles = async (list) => {
    if (!list.length || !me || presenceDirect()) return files(list);
    if (!(await askVisible("send files"))) return;
    // Give the direct connections a moment to open.
    const open = () =>
      [...peers.values()].some((p) => p.dc?.readyState === "open");
    for (let i = 0; i < 30 && !open(); i++)
      await new Promise((r) => setTimeout(r, 200));
    files(list);
  };
  const tell = tellPeer;
  window.tellPeer = (...args) => {
    if (presenceDirect()) return tell(...args);
    notice("Friend requests are unavailable while you are invisible.");
    return false;
  };
  const sync = syncConversation;
  window.syncConversation = () => {
    sync();
    const hidden = !presenceDirect();
    let note = $("dmHidden");
    if (hidden && !note) {
      note = el("section", null, "presenceNote");
      note.id = "dmHidden";
      note.append(el("p", directNote));
      const id = chatWith;
      button(note, "Appear online", () => {
        presenceSet("online");
        if (chatWith === id && $("dmHidden")) $("dmText")?.focus();
      });
      $("dmList").after(note);
    }
    if (!hidden) return note?.remove();
    $("dmSecurity").textContent = "";
    $("dmText").disabled = $("dmSend").disabled = true;
    $("dmOffline").hidden = true;
  };
  // Party buttons live in their own module, so stop the click before it arrives.
  $("partyNav")?.addEventListener(
    "click",
    (e) => {
      const b = e.target.closest("button");
      if (!b || presenceDirect()) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      askVisible(
        b.id === "startParty" ? "start a party" : "join the party",
      ).then((ok) => ok && b.isConnected && b.click());
    },
    true,
  );
}
document.addEventListener("DOMContentLoaded", gatePresence, { once: true });

/* drawing */
function presenceMark(holder, state) {
  if (!holder) return;
  let mark = holder.querySelector(":scope > .presenceMark");
  if (!mark) {
    mark = el("i", null, "presenceMark");
    mark.setAttribute("role", "img");
    holder.append(mark);
  }
  if (mark.dataset.state === state) return;
  mark.dataset.state = state;
  mark.title = presenceStates[state]?.[0] || "Offline";
  mark.setAttribute("aria-label", mark.title);
}
const presenceSeen = (id) => (id === me ? myPresence() : memberPresence(id));
function presenceMe() {
  const root = $("me"),
    u = member(me);
  if (!u || !root.firstChild) return;
  let text = root.querySelector(".meText");
  if (!text) {
    text = el("span", null, "meText");
    text.append(...[...root.children].slice(1), el("small"));
    root.append(text);
  }
  const state = myPresence(),
    title = presenceStates[state][0],
    line = state === "invisible" ? title : u.status || title;
  presenceMark(root.querySelector(".avatar"), state);
  if (text.lastChild.textContent !== line) text.lastChild.textContent = line;
  root.title = "Change your status · " + title;
  root.setAttribute(
    "aria-label",
    u.name + ", " + title + ". Change your status",
  );
}
$("me").setAttribute("role", "button");
$("me").tabIndex = 0;
$("me").onclick = () => me && openPresence();
$("me").onkeydown = (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  $("me").click();
};
// Names the first group. The others get theirs inside the list.
const presenceHeading = $("members").previousElementSibling;
function presenceRoster() {
  if (!me) return;
  for (const row of $("people").querySelectorAll(".roomMember"))
    presenceMark(
      row.querySelector(".avatar"),
      presenceSeen(row.dataset.speaker),
    );
  for (const row of $("members").querySelectorAll(".person")) presenceRow(row);
  presenceGroups();
  presenceMe();
}
function presenceRow(row) {
  const id = row.dataset.speaker;
  presenceMark(row.querySelector(".avatar"), presenceSeen(id));
  activityLine(row, id);
}
const presenceOrder = new Intl.Collator(undefined, {
  sensitivity: "base",
  numeric: true,
});
function presenceGroups() {
  const root = $("members"),
    groups = [
      ["invisible", "Invisible · only you"],
      ["online", "Online"],
      ["idle", "Idle"],
    ].map(([key, title]) => ({ key, title, rows: [] }));
  for (const row of root.querySelectorAll(".person")) {
    const state = presenceSeen(row.dataset.speaker),
      key = state === "dnd" ? "online" : state;
    (groups.find((g) => g.key === key) || groups[1]).rows.push(row);
  }
  const name = (row) => member(row.dataset.speaker)?.name || "";
  const nodes = [];
  for (const { key, title, rows } of groups) {
    if (!rows.length) continue;
    const first = !nodes.length,
      head = first
        ? presenceHeading
        : root.querySelector('h4[data-group="' + key + '"]') ||
          el("h4", null, "presenceGroup"),
      text = key === "invisible" ? title : title + " · " + rows.length;
    if (!first) head.dataset.group = key;
    if (head.textContent !== text) head.textContent = text;
    rows.sort((a, b) => presenceOrder.compare(name(a), name(b)));
    nodes.push(...(first ? [] : [head]), ...rows);
  }
  // Moving a row would take the focus away from it.
  if (
    nodes.some((n, i) => root.children[i] !== n) ||
    root.children.length > nodes.length
  ) {
    const focused = root.contains(document.activeElement)
      ? document.activeElement
      : null;
    root.replaceChildren(...nodes);
    focused?.focus();
  }
  activityClock();
}
// One member changed. Leave every other row alone.
function presencePatch(id) {
  for (const row of document.querySelectorAll(
    "#members .person, #people .roomMember",
  ))
    if (row.dataset.speaker === id) {
      if (row.matches(".person")) presenceRow(row);
      else presenceMark(row.querySelector(".avatar"), presenceSeen(id));
    }
  presenceGroups();
  if (id === me) presenceMe();
  const card = $("content").querySelector(".presenceCard");
  if ($("modal").open && card?.dataset.member === id) presenceFill(card, id);
}
function presenceProfile(root, id) {
  const face = root.querySelector(":scope > .avatar");
  presenceMark(face, memberPresence(id));
  const card = el("div", null, "presenceCard");
  card.dataset.member = id;
  root.append(card);
  presenceFill(card, id);
}
function presenceFill(card, id) {
  const face = card.parentElement.querySelector(":scope > .avatar");
  presenceMark(face, memberPresence(id));
  const line = el("p", null, "presenceState");
  presenceMark(line, memberPresence(id));
  line.append(presenceLabel(id));
  card.replaceChildren(line);
  activityCards(card, id);
}

/* choosing */
const presenceClock = (time) =>
  new Date(time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
let presenceDraw = null;
const presenceDialog = () => presenceDraw?.();
function openPresence() {
  const root = modal("Your status"),
    able = hostHas("presence");
  $("modal").className = "presenceDialog";
  const list = el("div", null, "presenceList"),
    rows = {};
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Status");
  root.append(list);
  let minutes = 0;
  for (const [state, [title, hint]] of Object.entries(presenceStates)) {
    const row = el("div", null, "presenceChoice"),
      b = button(row, "", () =>
        choosePresence(state, state === "dnd" ? minutes : 0),
      ),
      text = el("span");
    b.dataset.presence = state;
    presenceMark(b, state);
    b.firstChild.removeAttribute("role");
    b.firstChild.setAttribute("aria-hidden", "true");
    text.append(el("b", title), el("small", hint));
    b.append(text);
    b.disabled = !able && ["idle", "invisible"].includes(state);
    rows[state] = { b, hint: text.lastChild, base: hint };
    list.append(row);
    if (state !== "dnd") continue;
    const time = el("select");
    time.id = "dndTime";
    time.setAttribute("aria-label", "How long to stay on Do Not Disturb");
    for (const [n, name] of [
      [0, "Until I change it"],
      [30, "For 30 minutes"],
      [60, "For 1 hour"],
      [480, "For 8 hours"],
    ])
      time.add(new Option(name, n));
    time.onchange = () => {
      minutes = Number(time.value);
      choosePresence("dnd", minutes);
    };
    row.append(time);
  }
  const about = el(
    "small",
    able
      ? "While you are invisible, other members see you as if you had left. Voice, screen sharing, parties, private messages and files need you to be visible. The owner and moderators still see you in Server settings, and your name stays on anything you post, edit or react to." +
          (host
            ? " You host this server, so people can still tell that it is running."
            : "")
      : "The host of this server uses an older Sugar, so everyone sees you as online. Do Not Disturb still silences alerts on this device.",
    "presenceAbout",
  );
  root.append(about, el("h4", "Custom status"));
  const form = el("form", null, "presenceStatus"),
    status = el("input"),
    id = me,
    saved = () => JSON.parse(localStorage["profile." + me] || "{}");
  status.id = "quickStatus";
  status.maxLength = 80;
  status.placeholder = "What are you up to?";
  status.setAttribute("aria-label", "Custom status");
  status.value = saved().status || "";
  form.append(status);
  const save = button(form, "Save", null);
  save.type = "submit";
  const sync = () =>
    (save.disabled = status.value.trim() === (saved().status || ""));
  status.oninput = sync;
  sync();
  form.onsubmit = (e) => {
    e.preventDefault();
    if (me !== id || save.disabled) return;
    const profile = { ...saved(), status: status.value.trim() };
    localStorage["profile." + me] = JSON.stringify(profile);
    api.send({ type: "profile", ...profile });
    sync();
    notice(profile.status ? "Status saved" : "Status cleared");
  };
  root.append(form);
  activityFields(root, able);
  button(root, "Edit picture and banner", () => $("profile").click(), "pencil");
  presenceDraw = () => {
    if (!list.isConnected || !$("modal").open || !me)
      return (presenceDraw = null);
    for (const [state, { b, hint, base }] of Object.entries(rows)) {
      const on = able
        ? presenceMode === state
        : state === (presenceMode === "dnd" ? "dnd" : "online");
      b.setAttribute("aria-pressed", String(on));
      const text =
        state === "dnd" && on && presenceUntil
          ? "Until " + presenceClock(presenceUntil) + ", then Online."
          : base;
      if (hint.textContent !== text) hint.textContent = text;
    }
    if (!presenceUntil && presenceMode !== "dnd") $("dndTime").value = "0";
  };
  presenceDraw();
}

/* events */
api.onAway((away) => {
  presenceAway = away === true;
  presenceSync();
  presenceDialog();
});
api.listen((m) => {
  if (!me) return;
  if (m.type === "welcome") {
    ({ mode: presenceMode, until: presenceUntil } = presenceSaved(me));
    presenceAway = false;
    presenceSent = presenceShown = "";
    activityWelcome(m);
    presenceStart();
    if (presenceMode === "invisible" && !hostHas("presence"))
      notice(
        "This server's host uses an older Sugar and can't hide you. Everyone sees you as online.",
      );
  } else if (m.type === "users") {
    const shown = member(me)?.presence || "";
    if (shown !== presenceShown) {
      const back = presenceShown === "invisible";
      presenceShown = shown;
      // The host forgets what an invisible member was doing.
      if (back) activityReset();
    }
    for (const check of presenceWaiting) check();
    if ($("dmList") && $("modal").open) syncConversation();
  } else if (m.type === "presence") {
    const u = typeof m.id === "string" && member(m.id);
    if (!u) return;
    u.presence = m.state;
    u.activity = m.activity;
    presencePatch(m.id);
  }
});
// Calls and shares keep the idle status away.
const presenceMedia = new MutationObserver(presenceSync);
presenceMedia.observe($("voice"), { attributeFilter: ["hidden"] });
presenceMedia.observe($("share"), { attributeFilter: ["class"] });
new MutationObserver(() => {
  if (!$("room").hidden) return;
  clearTimeout(presenceTimer);
  presenceMode = "online";
  presenceUntil = 0;
  presenceAway = false;
  api.idleWatch(false).catch(() => {});
  activitySync();
  for (const check of presenceWaiting) check();
}).observe($("room"), { attributeFilter: ["hidden"] });

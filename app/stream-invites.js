"use strict";
// Invite members to watch a stream, or ask them to share. Travels between the
// two members only. The host is not involved.
const inviteLife = 120000,
  inviteWait = 30000;
const sentInvites = new Map(), // id -> { to, name, action, time, state }
  queuedInvites = new Map(), // member -> { until, asked }
  inviteCards = new Map(), // id -> { peer, m, node, until }
  inviteHistory = new Map(), // member -> times of the invites received
  mutedInviters = new Set();
let inviteTimer = null,
  // Watch was pressed before the stream arrived here.
  watchSoon = null;
const isId = (v) => typeof v === "string" && /^[a-f0-9-]{36}$/.test(v),
  openPeer = (id) => {
    const p = peers.get(id);
    return p?.dc?.readyState === "open" ? p : null;
  };

/* ---- Sending ---- */
function latestInvite(id, action) {
  let found = null;
  for (const s of sentInvites.values())
    if (s.to === id && s.action === action) found = s;
  return found;
}
const waitingInvite = (id, action) => {
  const s = latestInvite(id, action);
  return !!s && Date.now() - s.time < inviteWait;
};
function sendInvite(id, action, extra = {}) {
  const peer = openPeer(id);
  if (!peer) return false;
  if (sentInvites.size > 200) sentInvites.clear();
  const invite = crypto.randomUUID();
  sentInvites.set(invite, {
    to: id,
    name: peer.user.name,
    action,
    time: Date.now(),
    state: "sent",
  });
  peer.control({ type: "invite", action, id: invite, ...extra });
  // Older versions ignore invites and never confirm one.
  setTimeout(() => {
    const s = sentInvites.get(invite);
    if (s?.state !== "sent") return;
    s.state = "silent";
    invitesChanged();
  }, 6000);
  invitesChanged();
  return true;
}
function inviteToWatch(id, asked) {
  if (!member(id) || id === me) return;
  // Sent as soon as there is a stream and a connection.
  queuedInvites.set(id, { until: Date.now() + inviteLife, asked });
  if (display) sendQueued();
}
function sendQueued() {
  for (const [id, q] of queuedInvites) {
    if (Date.now() > q.until || !member(id)) queuedInvites.delete(id);
    else if (display && openPeer(id)) {
      queuedInvites.delete(id);
      // The member may have opened the stream in the meantime.
      if (peers.get(id).requested) continue;
      sendInvite(id, "watch", {
        stream: display.id,
        game: gameOf(activeProfile.name).slice(0, 60),
        ...(q.asked && { asked: q.asked }),
      });
    }
  }
  if (queuedInvites.size) startInviteTimer();
}
function askToShare(id) {
  if (waitingInvite(id, "ask")) return;
  if (sendInvite(id, "ask"))
    notice(tr("Asked {0} to share their screen.", member(id).name));
  else notice(tr("Still connecting to {0}.", member(id)?.name || "them"));
}
function inviteState(id) {
  if (peers.get(id)?.requested) return tr("Watching");
  if (queuedInvites.has(id))
    return openPeer(id) ? tr("Invited when you go live") : tr("Connecting…");
  const s = latestInvite(id, "watch");
  if (!s || Date.now() - s.time > inviteLife) return "";
  return {
    sent: tr("Sending…"),
    got: tr("Invited"),
    yes: tr("Joining"),
    no: tr("Not now"),
    silent: tr("No reply · may need a newer Sugar"),
  }[s.state];
}

/* ---- Receiving ---- */
function streamInvite(peer, m) {
  if (m?.type !== "invite") return false;
  const id = peer.user.id;
  if (!isId(m.id) || peers.get(id) !== peer) return true;
  if (m.action === "answer") {
    const s = sentInvites.get(m.id);
    if (
      s?.to === id &&
      ["got", "yes", "no"].includes(m.value) &&
      Date.now() - s.time < inviteLife + 10000 &&
      !["yes", "no"].includes(s.state)
    ) {
      s.state = m.value;
      answered(peer.user.name, s);
    }
    return true;
  }
  if (m.action !== "watch" && m.action !== "ask") return true;
  if (
    m.action === "watch" &&
    (typeof m.stream !== "string" ||
      !m.stream ||
      m.stream.length > 64 ||
      typeof m.game !== "string" ||
      m.game.length > 60)
  )
    return true;
  const now = Date.now(),
    times = (inviteHistory.get(id) || []).filter((t) => now - t < 600000);
  // Someone they asked may answer with a stream right away.
  const wanted =
    m.action === "watch" &&
    isId(m.asked) &&
    sentInvites.get(m.asked)?.to === id &&
    sentInvites.get(m.asked).action === "ask" &&
    !sentInvites.get(m.asked).used;
  if (wanted) sentInvites.get(m.asked).used = true;
  else if (times.length >= 6 || now - (times.at(-1) || 0) < 8000) return true;
  inviteHistory.set(id, [...times, now]);
  peer.control({ type: "invite", action: "answer", id: m.id, value: "got" });
  if (mutedInviters.has(id) && !wanted) return true;
  if (m.action === "watch" && peer.watching && peer.remoteStream === m.stream)
    return true;
  // One card per person and kind.
  for (const [old, c] of inviteCards)
    if (c.peer === peer && c.m.action === m.action) closeCard(old);
  showCard(peer, m, wanted);
  return true;
}
function answered(name, s) {
  invitesChanged();
  if (s.state === "got") return;
  notice(
    s.action === "ask"
      ? s.state === "yes"
        ? tr("{0} is choosing what to share.", name)
        : tr("{0} can't share right now.", name)
      : s.state === "yes"
        ? tr("{0} is joining your stream.", name)
        : tr("{0} can't watch right now.", name),
  );
}

/* ---- Cards ---- */
const cardRoot = el("div");
cardRoot.id = "inviteCards";
cardRoot.popover = "manual";
cardRoot.setAttribute("role", "region");
cardRoot.setAttribute("aria-label", tr("Invitations and events"));
document.body.append(cardRoot);
// Everything outside an open dialog is out of reach, so the cards move into it.
// The card of a starting event stands in the same stack.
function placeInvites() {
  const home = $("modal").open ? $("modal") : document.body,
    open = cardRoot.matches(":popover-open"),
    any = cardRoot.childElementCount > 0;
  if (cardRoot.parentElement !== home) home.append(cardRoot);
  else if (open === any) return;
  besideMessages();
  if (!any) return open && cardRoot.hidePopover();
  if (!cardRoot.matches(":popover-open")) cardRoot.showPopover();
}
// Cards stand in the corner of the messages, whichever panels are beside them, so
// that the buttons in the panels stay in reach. With a dialog open they go beside
// it, or alerts over its title where there is no room.
function besideMessages() {
  const place = (cards, values) => {
    for (const key in values)
      if (cards.style[key] !== values[key]) cards.style[key] = values[key];
  };
  let right = 16,
    width = "",
    over = false;
  if ($("modal").open) {
    const room = innerWidth - $("modal").getBoundingClientRect().right - 28;
    over = room < 240;
    if (!over && room < 350) width = Math.floor(room) + "px";
  } else {
    // Not getBoundingClientRect, because the panels may still be gliding.
    const main = $("room").querySelector("main"),
      end =
        main.offsetLeft +
        main.offsetWidth -
        parseFloat(getComputedStyle(main).paddingRight);
    if (end) right = Math.max(16, innerWidth - end + 16);
  }
  place(cardRoot, { right: right + "px", width });
  if (over) {
    const x = $("close").getBoundingClientRect();
    right = innerWidth - x.left + 6;
  }
  alertCards.classList.toggle("over", over);
  place(alertCards, {
    right: right + "px",
    width,
    top: over ? $("modal").getBoundingClientRect().top + 4 + "px" : "",
  });
}
new ResizeObserver(besideMessages).observe($("modal"));
addEventListener("sugar:layout", besideMessages);
new MutationObserver(placeInvites).observe($("modal"), {
  attributeFilter: ["open"],
});
function showCard(peer, m, wanted) {
  const { name } = peer.user,
    watch = m.action === "watch",
    node = el("section", null, "inviteCard"),
    text = el("div", null, "inviteText"),
    row = el("div", null, "inviteActions");
  const title = !watch
    ? tr("{0} asks you to share your screen", name)
    : wanted
      ? tr("{0} started sharing", name)
      : tr("{0} invites you to watch", name);
  text.append(el("b", title), el("small"));
  node.setAttribute("role", "group");
  node.setAttribute("aria-label", title);
  if (watch) node.append(thumbnail());
  else node.append(portrait(member(peer.user.id) || peer.user));
  const main = button(
    row,
    watch ? tr("Watch") : tr("Share…"),
    () => {
      answer("yes");
      if (watch) watchInvite(peer, m.stream);
      else shareFor(peer.user.id, m.id);
    },
    "monitor-up",
  );
  main.className = "primary";
  button(row, tr("Not now"), () => answer("no"));
  const mute = button(row, tr("Mute"), () => {
    mutedInviters.add(peer.user.id);
    answer("no");
    for (const [id, c] of inviteCards) if (c.peer === peer) closeCard(id);
    notice(
      tr(
        "Invites from {0} are muted until you quit Sugar. Undo this in their profile.",
        name,
      ),
    );
  });
  mute.className = "inviteMute";
  mute.title = tr("Mute invites from {0} until you quit Sugar", name);
  mute.setAttribute("aria-label", mute.title);
  node.append(text, row);
  node.onkeydown = (e) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    answer("no");
  };
  function answer(value) {
    closeCard(m.id);
    peer.control({ type: "invite", action: "answer", id: m.id, value });
  }
  inviteCards.set(m.id, {
    peer,
    m,
    node,
    seen: false,
    born: Date.now(),
    until: Date.now() + inviteLife,
  });
  cardRoot.append(node);
  while (inviteCards.size > 3) closeCard(inviteCards.keys().next().value);
  refreshCards();
  placeInvites();
  startInviteTimer();
  const body = watch ? node.querySelector("small").textContent : "";
  notifySound("call", { from: peer.user.id });
  alertUser({
    kind: "invite",
    title,
    body,
    card: true,
    onClick: () => main.isConnected && main.focus(),
  });
}
function closeCard(id) {
  const card = inviteCards.get(id);
  if (!card) return;
  const focused = card.node.contains(document.activeElement);
  inviteCards.delete(id);
  card.node.remove();
  placeInvites();
  if (focused && !$("modal").open) $("message").focus();
}
function refreshCards() {
  for (const [id, c] of inviteCards) {
    const { peer, m } = c;
    if (!me || peers.get(peer.user.id) !== peer || Date.now() > c.until) {
      closeCard(id);
      continue;
    }
    if (m.action !== "watch") continue;
    const live = peer.sharing && peer.remoteStream === m.stream;
    if (live) c.seen = true;
    // The announcement of a new stream can arrive a moment after the invite.
    if ((!live && (c.seen || Date.now() - c.born > 10000)) || peer.watching) {
      closeCard(id);
      continue;
    }
    const preview = live ? peer.preview : null;
    setThumbnail(c.node.querySelector(".thumb"), preview?.image || "");
    setText(
      c.node.querySelector("small"),
      m.game || preview?.game || tr("Sharing a screen"),
    );
  }
}
function watchInvite(peer, stream) {
  $("modal").close();
  if (typeof partyMode !== "undefined") partyMode.hide();
  if (peer.sharing && peer.remoteStream === stream) {
    if (!peer.watching) peer.watch(true);
    return;
  }
  watchSoon = { peer, stream, until: Date.now() + 15000 };
  startInviteTimer();
}
function shareFor(id, asked) {
  if (display) return inviteToWatch(id, asked);
  pickSourceFor(id, asked);
}
// The picker lists them as invited, so this can be changed there.
function pickSourceFor(id, asked) {
  const add = () => chosenInvites?.add(id, asked);
  if (presenceDirect()) {
    openPicker();
    add();
  }
  // Asks to be visible first.
  else openPicker().then((ok) => ok !== false && add());
}
function checkInvites() {
  refreshCards();
  if (watchSoon) {
    const { peer, stream, until } = watchSoon;
    if (peers.get(peer.user.id) !== peer) watchSoon = null;
    else if (peer.sharing && peer.remoteStream === stream) {
      watchSoon = null;
      if (!peer.watching) peer.watch(true);
    } else if (Date.now() > until) {
      watchSoon = null;
      notice(tr("{0} is no longer sharing.", peer.user.name));
    }
  }
  sendQueued();
  if (!inviteCards.size && !watchSoon && !queuedInvites.size) {
    clearInterval(inviteTimer);
    inviteTimer = null;
  }
}
// Runs only while an invite is open.
function startInviteTimer() {
  inviteTimer ??= setInterval(checkInvites, 1000);
}
window.addEventListener("sugar:streams", checkInvites);

/* ---- Where invites start ---- */
let inviteList = null;
function invitesChanged() {
  if (inviteList?.root.isConnected) inviteList.draw();
}
function openInviteList() {
  const root = modal(tr("Invite to watch")),
    list = el("div", null, "inviteList");
  root.append(el("p", tr("They get a card with a Watch button.")), list);
  const everyone = button(root, tr("Invite everyone"), () => {
    for (const u of users) if (canInvite(u.id)) inviteToWatch(u.id);
    invitesChanged();
  });
  const rows = new Map();
  function draw() {
    if (!display) {
      list.replaceChildren(el("p", tr("You are not sharing anymore.")));
      everyone.hidden = true;
      return;
    }
    const others = users.filter((u) => u.id !== me);
    // Rows stay in place, so the focus does not jump.
    for (const [id, row] of rows)
      if (!others.some((u) => u.id === id)) {
        row.remove();
        rows.delete(id);
      }
    for (const u of others) {
      if (!rows.has(u.id)) {
        const row = el("div", null, "inviteRow");
        row.append(portrait(u), el("b", u.name), el("small"));
        row.lastChild.setAttribute("role", "status");
        button(row, tr("Invite"), () => {
          inviteToWatch(u.id);
          draw();
        }).setAttribute("aria-label", tr("Invite {0}", u.name));
        rows.set(u.id, row);
        list.append(row);
      }
      const row = rows.get(u.id);
      setText(row.querySelector("small"), inviteState(u.id));
      row.querySelector("button").disabled = !canInvite(u.id);
    }
    if (!others.length)
      list.replaceChildren(el("p", tr("Nobody else is here.")));
    everyone.hidden = others.length < 2;
    everyone.disabled = !others.some((u) => canInvite(u.id));
  }
  inviteList = { root: list, draw };
  draw();
  const refresh = setInterval(draw, 2000);
  cleanup = () => clearInterval(refresh);
}
const canInvite = (id) =>
  id !== me &&
  !peers.get(id)?.requested &&
  !queuedInvites.has(id) &&
  !waitingInvite(id, "watch");
// Sits in the panel of the running stream, which is redrawn around it.
const inviteOpen = el("button", tr("Invite to watch"));
inviteOpen.type = "button";
inviteOpen.id = "inviteWatch";
inviteOpen.onclick = openInviteList;
icon(inviteOpen, "user-plus");
function invitePanel(panel) {
  if (!display) {
    inviteOpen.remove();
    if (!me) {
      queuedInvites.clear();
      sentInvites.clear();
      watchSoon = null;
      for (const id of [...inviteCards.keys()]) closeCard(id);
    }
    return;
  }
  if (inviteOpen.parentElement !== panel)
    panel.querySelector(".streamInfo").after(inviteOpen);
  // The members must hear about the stream before the invite for it.
  if (queuedInvites.size) setTimeout(sendQueued);
}
// Choice of members in the source picker. Returns what to do once sharing starts.
let chosenInvites = null;
function inviteChooser(root) {
  const chosen = new Map(),
    box = el("details", null, "inviteChooser"),
    head = el("summary"),
    list = el("div");
  box.append(head, list);
  root.append(box);
  const others = users.filter((u) => u.id !== me);
  box.hidden = !others.length;
  const title = () =>
    (head.textContent = chosen.size
      ? tr(
          "Invite to watch · {0}",
          [...chosen.keys()]
            .map((id) => member(id)?.name || tr("Offline"))
            .join(", "),
        )
      : tr("Invite members to watch"));
  for (const u of others) {
    const line = el("label"),
      check = el("input");
    check.type = "checkbox";
    check.dataset.member = u.id;
    check.onchange = () => {
      if (check.checked) chosen.set(u.id);
      else chosen.delete(u.id);
      title();
    };
    line.append(check, portrait(u), el("span", u.name));
    list.append(line);
  }
  title();
  chosenInvites = {
    add(id, asked) {
      const check = list.querySelector(
        '[data-member="' + CSS.escape(id) + '"]',
      );
      if (!check) return;
      check.checked = true;
      chosen.set(id, asked);
      box.open = true;
      title();
    },
  };
  return () => {
    for (const [id, asked] of chosen) inviteToWatch(id, asked);
  };
}
// The part of a member's profile.
function streamInviteActions(root, id) {
  const peer = peers.get(id),
    { name } = member(id);
  if (peer?.sharing)
    button(
      root,
      peer.watching ? tr("Watching their stream") : tr("Watch their stream"),
      () => {
        $("modal").close();
        if (!peer.watching) peer.watch(true);
      },
      "monitor-up",
    ).disabled = peer.watching;
  else {
    const ask = button(
      root,
      tr("Ask to share their screen"),
      () => {
        askToShare(id);
        ask.disabled = waitingInvite(id, "ask");
      },
      "monitor-up",
    );
    ask.disabled = waitingInvite(id, "ask");
    if (ask.disabled) ask.title = tr("Asked a moment ago");
    if (!presenceDirect()) {
      ask.disabled = true;
      ask.title = tr("Unavailable while you are invisible");
    }
  }
  const invite = button(
    root,
    tr("Invite to watch"),
    () => {
      if (!display) return pickSourceFor(id);
      inviteToWatch(id);
      $("modal").close();
      notice(tr("Invited {0} to your stream.", name));
    },
    "user-plus",
  );
  invite.disabled = !!display && !canInvite(id);
  if (invite.disabled) invite.title = inviteState(id);
  if (mutedInviters.has(id))
    button(root, tr("Allow invites again"), (e) => {
      mutedInviters.delete(id);
      e.currentTarget.remove();
    });
}

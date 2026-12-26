"use strict";
const $ = (id) => document.getElementById(id),
  api = window.bridge;
// The pages that show messages. popout.js adds the chat window.
const pages = new Set([document]);
const everywhere = (selector) =>
  [...pages].flatMap((page) => [...page.querySelectorAll(selector)]);
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
function icon(e, name) {
  const i = el("img");
  i.src = "icons/" + name + ".svg";
  i.alt = "";
  e.prepend(i);
}
function label(id, text, i) {
  $(id).textContent = text;
  icon($(id), i);
}
// Texts name the keys of Windows and Linux. A Mac has its own.
const forKeys = (text) =>
  api.mac
    ? text
        .replaceAll("Ctrl+Alt+", "⌘⌥")
        .replaceAll("Ctrl+Shift+", "⌘⇧")
        .replaceAll("Ctrl+", "⌘")
    : text;
$("inbox").title = forKeys($("inbox").title);
for (const e of document.querySelectorAll("[data-i]")) icon(e, e.dataset.i);
$("minWindow").onclick = $("hideWindow").onclick = () =>
  api.windowAction("hide");
$("maxWindow").onclick = () => api.windowAction("maximize");
$("hideWindow").oncontextmenu = (e) => {
  e.preventDefault();
  api.windowAction("menu");
};
// Everything outside an open dialog is out of reach, so the buttons move into it.
function keepControls(controls, dialog) {
  const place = () => {
    const home = dialog.open ? dialog : controls.ownerDocument.body;
    if (controls.parentNode === home) return;
    home.append(controls);
    controls.popover = dialog.open ? "manual" : null;
    if (dialog.open) controls.showPopover();
  };
  new MutationObserver(place).observe(dialog, { attributeFilter: ["open"] });
}
keepControls($("windowControls"), $("modal"));
api.onWindowSize((maximized) => {
  const b = $("maxWindow");
  b.title = maximized ? tr("Restore") : tr("Maximize");
  b.setAttribute("aria-label", b.title);
  b.classList.toggle("restoring", maximized);
});
document.addEventListener("keydown", (e) => {
  // On a Mac the menu has this key.
  if (!api.mac && e.ctrlKey && !e.altKey && !e.shiftKey && e.code === "KeyQ") {
    e.preventDefault();
    api.windowAction("quit");
  }
});
let timer;
// Dialogs cover everything outside the browser's top layer, whatever its z-index.
function raiseNotice() {
  const t = $("toast");
  if (t.hidden) return;
  if (t.matches(":popover-open")) t.hidePopover();
  t.showPopover();
}
function notice(text) {
  $("toast").hidden = false;
  $("toast").textContent = tr.said(text);
  raiseNotice();
  clearTimeout(timer);
  timer = setTimeout(() => {
    $("toast").hidden = true;
    $("toast").hidePopover();
  }, 4500);
}
function modal(text) {
  tidy();
  releaseTalk();
  $("heading").textContent = text;
  $("content").replaceChildren();
  $("modal").showModal();
  raiseNotice();
  return $("content");
}
$("close").onclick = () => $("modal").close();
function button(parent, text, fn, i) {
  const b = el("button", text);
  b.type = "button";
  b.onclick = fn;
  if (i) icon(b, i);
  parent.append(b);
  return b;
}
let joining = false,
  me,
  host,
  users = [],
  posts = [],
  seen = new Set(),
  channel = "general";
// What this host supports beyond the basics.
let features = [];
const hostHas = (n) => features.includes(n);
const peers = new Map(),
  channels = ["general", "gaming", "off-topic"];
$("nickname").value = localStorage.rallyName || "";
function mode(join) {
  joining = join;
  $("join").classList.toggle("selected", join);
  $("create").classList.toggle("selected", !join);
  $("hosting").hidden = $("saved").hidden = join;
  $("joining").hidden = !join;
  $("joinLock").hidden = !join;
  $("securityRow").hidden = join;
  $("url").required = join;
  $("title").required = !join;
  $("start").textContent = join ? tr("Join server") : tr("Create & host");
  $("hint").textContent = join
    ? prefs.hideIp
      ? tr(
          "Only join hosts you trust. The host can see your IP address, other members can't.",
        )
      : tr(
          "Only join hosts you trust. Members can see your IP address. You can hide it in Settings, under Network & updates.",
        )
    : tr("History stays on this computer. Keep -Sugar- open to host.");
}
// Joining needs every script, and the first ones run before the page is complete.
$("start").disabled = true;
addEventListener("load", () => {
  $("start").disabled = false;
  // A saved server that is clicked earlier would not open.
  saved();
});
$("create").onclick = () => mode(false);
$("join").onclick = () => mode(true);
async function saved() {
  const { servers, unreadable, copies, joined } = await api.list();
  if (unreadable)
    notice(
      tr("Some saved rooms could not be read. Their files were left in place."),
    );
  $("saved").replaceChildren();
  if (servers.length) $("saved").append(el("h4", tr("Host again")));
  for (const r of servers) {
    const b = button(
      $("saved"),
      r.title,
      () => (r.encrypted ? unlockRoom(r) : start({ id: r.id })),
      "server",
    );
    joinedServers.watch(b, r.id);
  }
  handover.copies(copies);
  joinedServers.draw(joined);
}
$("setup").onsubmit = (e) => {
  e.preventDefault();
  start(
    joining
      ? { invite: $("url").value.trim(), password: $("joinPassword").value }
      : {
          title: $("title").value,
          port: Number($("port").value),
          ...creation,
          template: serverAdmin.template(),
        },
  );
};
let lastPassword,
  lastInvite,
  retryCount = 0,
  retryTimer;
async function start(opts, retry = false) {
  if ($("start").disabled || installingLinux) return;
  const name = $("nickname").value.trim();
  if (!name) return notice(tr("Enter your display name"));
  if (opts.invite === "") return notice(tr("Paste an invite"));
  if (!retry) {
    clearTimeout(retryTimer);
    retryCount = 0;
    lastInvite = opts.invite;
    lastPassword = opts.invite ? opts.password : undefined;
  }
  localStorage.rallyName = name;
  $("start").disabled = true;
  $("start").textContent = tr("Connecting…");
  // The last server's host must not count here. Hiding the address depends on it.
  host = null;
  try {
    const opened = await api.start({ ...opts, name, presence: presenceBook() });
    host = opened?.member ? null : opened;
    // A stand-in hosts this server right now, so this became a normal visit.
    if (opened?.member) {
      mode(true);
      lastInvite = opened.invite;
    }
    $("joinPassword").value = "";
    creation = {};
    $("template").value = "";
    $("secureHint").textContent = "";
    $("invite").hidden = !host;
  } catch (e) {
    if (opts.follow && handover.failed()) return;
    if (retry && reconnect()) return;
    notice(e.message.split("Error: ").pop());
    leave();
    keepInvite(opts.invite);
  }
}
// After a failed join the invite stays, so it can be checked or tried again.
function keepInvite(invite) {
  if (!invite) return;
  mode(true);
  $("url").value = invite;
}
function reconnect() {
  const invite = lastInvite,
    password = lastPassword,
    canRetry = invite && (me || retryCount) && retryCount < 6;
  leave();
  if (!canRetry) return false;
  lastInvite = invite;
  lastPassword = password;
  const delay = Math.min(30, 2 ** retryCount++);
  const c = modal(tr("Reconnecting…"));
  c.append(
    el(
      "p",
      tr(
        "Retrying in {0} seconds. Microphone and screen sharing will stay off.",
        delay,
      ),
    ),
  );
  button(c, tr("Cancel"), () => $("modal").close());
  let pending = true;
  retryTimer = setTimeout(() => {
    if (!pending || !$("modal").open) return;
    pending = false;
    $("modal").close();
    start({ invite, password }, true);
  }, delay * 1000);
  cleanup = () => {
    if (pending) {
      clearTimeout(retryTimer);
      lastInvite = null;
    }
  };
  return true;
}
// Keeping the room lets this window return to a server that is still wanted.
function leave(keep) {
  clearTimeout(retryTimer);
  lastInvite = null;
  lastPassword = undefined;
  resetSocial();
  me = null;
  stopMedia();
  for (const p of peers.values()) p.close();
  peers.clear();
  if (keep !== true) api.stop();
  $("modal").close();
  $("room").hidden = true;
  $("home").hidden = false;
  $("start").disabled = false;
  $("joinPassword").value = "";
  $("url").value = "";
  $("nickname").disabled = false;
  mode(joining);
  saved();
  setTimeout(resumeLinuxUpdate, 1000);
}
$("exit").onclick = () => {
  if (!host) return leave();
  if (handover.exit()) return;
  const c = modal(tr("Stop hosting?"));
  c.append(
    el(
      "p",
      tr(
        "Everyone will disconnect. You can reopen this server with its saved history.",
      ),
    ),
  );
  const stop = button(
    c,
    tr("Stop server"),
    async () => {
      stop.disabled = true;
      // Tells the others that nobody has to take over.
      await api.closeServer().catch(() => {});
      leave();
    },
    "log-out",
  );
};
$("invite").onclick = () => {
  const c = modal(tr("Invite friends")),
    input = el("input"),
    options = el("datalist");
  c.append(
    el(
      "p",
      tr(
        "Share a private internet link. No router setup needed. Keep this server open. Anyone who joins can read recent messages in the channels open to them.",
      ),
    ),
  );
  const duration = el("select");
  duration.id = "lifetime";
  for (const [text, n] of [
    [tr("No expiry"), 0],
    [tr("15 minutes"), 900],
    [tr("1 hour"), 3600],
    [tr("24 hours"), 86400],
    [tr("7 days"), 604800],
  ])
    duration.add(new Option(text, n));
  const { uses, name } = serverAdmin.inviteOptions(c, duration);
  const terms = () => ({
    seconds: Number(duration.value),
    uses: Number(uses.value),
    label: name.value.trim(),
  });
  const copyLink = button(
    c,
    tr("Copy internet invite"),
    async () => {
      const current = host;
      copyLink.disabled = true;
      copyLink.textContent = tr("Connecting to relay…");
      try {
        const link = await api.internetInvite(terms());
        if (
          !me ||
          host !== current ||
          !copyLink.isConnected ||
          !$("modal").open
        )
          return;
        await api.copy(link);
        $("modal").close();
        notice(tr("Internet invite copied. Send it privately."));
      } catch {
        hint.textContent = tr(
          "Could not reach the relay. Retry or use the local invite below.",
        );
      } finally {
        copyLink.disabled = false;
        copyLink.textContent = tr("Copy internet invite");
      }
    },
    "copy",
  );
  copyLink.id = "copyInternet";
  copyLink.className = "primary";
  const hint = el(
    "small",
    tr(
      "Uses Iroh relays for encrypted connections. {0} People who already joined stay members when a link ends.",
      handover.active()
        ? tr("Internet links keep working when a stand-in takes over.")
        : tr("Internet links also stop working when you stop hosting."),
    ),
  );
  c.append(hint, el("h4", tr("Direct connection · optional")));
  options.id = "addresses";
  input.setAttribute("list", "addresses");
  input.value = host.addresses[0] || "127.0.0.1";
  for (const addr of host.addresses) options.append(el("option", addr));
  c.append(
    el(
      "p",
      tr(
        "For a direct LAN or VPN invite, use your address on that network. TCP port {0}.",
        host.invite.split(":")[2].split("/")[0],
      ),
    ),
    input,
    options,
    el(
      "p",
      tr(
        "The options above apply to this link too. You can see and revoke links in Server settings.",
      ),
    ),
  );
  input.setAttribute("aria-label", tr("Direct connection address"));
  const direct = el("small");
  direct.setAttribute("role", "status");
  const copyDirect = button(
    c,
    tr("Copy private invite"),
    async () => {
      const address = input.value.trim(),
        current = host;
      if (!/^[a-zA-Z0-9.-]+$/.test(address)) return input.focus();
      copyDirect.disabled = true;
      try {
        const link = await api.directInvite({ address, ...terms() });
        if (host !== current || !copyDirect.isConnected || !$("modal").open)
          return;
        await api.copy(link);
        $("modal").close();
        notice(tr("Invite copied"));
      } catch {
        direct.textContent = tr("Could not create the invite. Try again.");
      } finally {
        copyDirect.disabled = false;
      }
    },
    "copy",
  );
  c.append(direct);
};
function avatar(name) {
  const a = el("span", Array.from(name)[0].toUpperCase(), "avatar");
  a.style.background = ["#ffd494", "#6ecfee", "#59e2ce", "#88bfff", "#8ceabe"][
    name.codePointAt(0) % 5
  ];
  return a;
}
function roster() {
  $("members").replaceChildren();
  drawRooms();
  $("count").textContent = users.length;
  for (const u of users) {
    const item = el("div", null, "person");
    item.dataset.speaker = u.id;
    item.append(
      avatar(u.name),
      el("b", u.name + (u.id === me ? tr(" (you)") : "")),
    );
    person(item, u);

    if (u.id !== me)
      item.title =
        peers.get(u.id)?.dc?.readyState === "open"
          ? tr("Peer-to-peer connected")
          : tr("Host chat fallback");
    $("members").append(item);
    if (u.id === me) $("me").replaceChildren(portrait(u), el("span", u.name));
  }
  presenceRoster();
  liveBadges();
  voiceRings.refresh();
  linkQuality.draw();
}
function tabs() {
  $("channels").replaceChildren();
  const { counts, tags } = updateInbox();
  for (const key of channels) {
    const b = button(
      $("channels"),
      key +
        (counts.has(key)
          ? (tags.has(key) ? "  @ " : "  • ") + counts.get(key)
          : ""),
      () => select(key),
      "hash",
    );
    if (counts.has(key)) b.classList.add("unread");
    if (channel === key) {
      b.classList.add("selected");
      b.setAttribute("aria-current", "true");
    } else if (drafts.has(key))
      b.append(el("small", tr("Draft"), "draftLabel"));
    if (tags.has(key)) b.classList.add("tagged");
    serverAdmin.markText(b, key);
    notifyMark(b, key);
  }
}
// A forced switch happens when a channel disappears. It must not pull someone
// who is typing in a party into a public channel.
function select(key, forced = false) {
  const covered = forced && partyMode.cover(),
    old = channelMotion.from();
  if (!covered) partyMode.hide();
  clearReply();
  if ($("message").value) drafts.set(channel, $("message").value);
  else drafts.delete(channel);
  channel = key;
  const fresh = posts.filter(
    (m) => m.channel === key && pendingPosts.has(keyOf(m)),
  );
  if (!covered) for (const m of fresh) pendingPosts.delete(keyOf(m));
  tabs();
  $("search").value = "";
  showChannel(key);
  $("message").value = drafts.get(key) || "";
  drafts.delete(key);
  serverAdmin.composer();
  render();
  if (covered) return;
  $("message").focus();
  if (fresh.length) jump(keyOf(fresh[0]));
  channelMotion.play(old);
}
const topics = new Map([
  ["general", tr("The gathering spot for everyone.")],
  ["gaming", tr("Find teammates and plan a session.")],
  ["off-topic", tr("Anything else on your mind?")],
]);
function showChannel(key) {
  $("channel").textContent = key || tr("No channels");
  $("welcome").textContent = key
    ? tr("Welcome to #{0}", key)
    : tr("Nothing to read yet");
  $("sub").textContent = key
    ? topics.get(key) || tr("A custom channel for this server.")
    : tr("No text channels are open to your role.");
}
function draw(m) {
  if (
    m.channel === channel &&
    (m.name + " " + visibleText(m))
      .toLowerCase()
      .includes($("search").value.toLowerCase())
  )
    $("posts").append(postRow(m));
}
// What a message row needs from the window it is shown in. popout.js has its own.
const mainView = {
  modal: (text) => modal(text),
  close: () => $("modal").close(),
  get dialog() {
    return $("modal");
  },
  jump: (key) => jump(key),
  reply: (m) => startReply(m),
  person: (id) => openPerson(id),
  get box() {
    return $("message");
  },
};
function postRow(m, view = mainView) {
  m = { ...m, text: visibleText(m) };
  const a = el("article"),
    d = el("div"),
    date = new Date(m.time);
  d.append(
    el("b", m.name),
    el(
      "time",
      date.toLocaleString(tr.locale, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    ),
    el("p", m.text),
  );
  const face = portrait(users.find((u) => u.id === m.from) || { name: m.name });
  for (const target of [face, d.firstElementChild])
    target.oncontextmenu = (e) => {
      e.preventDefault();
      if (member(m.from)) view.person(m.from);
    };
  if (mentionsMe(m)) a.classList.add("mentioned");
  decorate(a, d, m, view);
  d.firstElementChild.style.color = face.style.backgroundColor || "var(--aqua)";
  a.append(face, d);
  return a;
}
function bottom() {
  $("feed").scrollTop = $("feed").scrollHeight;
}
// Every reaction, pin and channel change draws the posts again. The keyboard stays
// on the same control of the same post.
function focusedPart(list = $("posts")) {
  const at = list.ownerDocument.activeElement,
    post = list.contains(at) && at.closest("article"),
    parts = (a) => [...a.querySelectorAll("button, [tabindex]")];
  if (!post || at.matches(".reaction")) return;
  const n = parts(post).indexOf(at),
    name = at.getAttribute("aria-label") || at.textContent;
  return () => {
    const now = [...list.children].find(
      (a) => a.dataset.post === post.dataset.post,
    );
    if (!now) return;
    const found = parts(now),
      same = (b) => (b.getAttribute("aria-label") || b.textContent) === name;
    (found[n]?.className === at.className ? found[n] : found.find(same))?.focus(
      { preventScroll: true },
    );
  };
}
function render(preserve = false) {
  const feed = $("feed"),
    top = feed.scrollTop;
  const reading =
    preserve === true && feed.scrollHeight - top - feed.clientHeight > 45;
  const back = focusedPart();
  $("posts").replaceChildren();
  posts.forEach(draw);
  back?.();
  $("intro").hidden = !!$("search").value;
  if (reading) feed.scrollTop = top;
  else bottom();
}
$("search").oninput = render;
const keyOf = (m) => m.from + "/" + m.id;
function add(m) {
  if (meta?.changes?.[keyOf(m)]?.deleted || seen.has(keyOf(m))) return;
  // Direct copies bypass the host, so check the sender's permission here.
  if (m.type === "chat" && !serverAdmin.canPost(m.channel, m.from)) return;
  seen.add(keyOf(m));
  posts.push(m);
  messageSound(m);
  // The server keeps 500 posts and forgets edits to older ones.
  if (posts.length > 500) {
    const old = keyOf(posts.shift());
    pendingPosts.delete(old);
    [...$("posts").children].find((a) => a.dataset.post === old)?.remove();
  }
  if (m.channel !== channel) {
    if (m.from !== me) pendingPosts.add(keyOf(m));
    tabs();
    announce(m);
    return;
  }
  announce(m);
  const f = $("feed"),
    scroll =
      f.scrollHeight - f.scrollTop - f.clientHeight < 100 || m.from === me;
  if ($("inboxResults") && $("modal").open) listInbox();
  const last = $("posts").lastElementChild;
  draw(m);
  // Only a new message rises. Drawing the list again does not repeat it.
  if ($("posts").lastElementChild !== last)
    $("posts").lastElementChild.classList.add("fresh");
  if (scroll) bottom();
}
$("compose").onsubmit = (e) => {
  e.preventDefault();
  const text = $("message").value.trim();
  if (!text || !me) return;
  if (!serverAdmin.canPost(channel))
    return notice(tr("Your role can't post in this channel."));
  sendPost(channel, text, replyKey);
  clearReply();
  $("message").value = "";
  $("message").focus();
};
function sendPost(channel, text, reply) {
  const m = { type: "chat", channel, id: crypto.randomUUID(), text, reply };
  const direct = [];
  for (const [id, p] of peers)
    if (p.dc?.readyState === "open" && serverAdmin.canView(channel, id)) {
      try {
        p.dc.send(JSON.stringify(m));
        direct.push(id);
      } catch {}
    }
  api.send({ ...m, direct });
}
$("message").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("compose").requestSubmit();
  }
};
api.listen((m) => {
  if (serverAdmin.event(m)) return;
  if (m.type === "denied") {
    const url = lastInvite;
    leave();
    mode(true);
    keepInvite(url);
    $("hint").textContent = tr("Password required or incorrect. Try again.");
    $("joinPassword").focus();
    return;
  }
  if (m.type === "replaced") {
    leave();
    notice(tr("You joined this server from another device."));
    return;
  }
  if (m.type === "closed") {
    if (recovery.closed(m) || handover.closed(m)) return;
    const url = lastInvite;
    if (!reconnect()) {
      keepInvite(url);
      notice(closedText(m.reason));
      if (url) $("hint").textContent = closedText(m.reason);
    }
    return;
  }
  if (m.type === "welcome") {
    retryCount = 0;
    features = Array.isArray(m.features) ? m.features : [];
    me = m.id;
    resetSocial();
    initSocial(m.meta);
    posts = m.history;
    seen = new Set(posts.map(keyOf));
    users = [];
    $("server").textContent = m.title;
    $("room").hidden = false;
    $("home").hidden = true;
    $("status").textContent = joining
      ? tr("●  Connected")
      : tr("●  Hosting locally");
    select(serverAdmin.firstChannel());
    goLiveState();
    return;
  }
  if (!me) return;
  if (m.type === "latency") linkQuality.latency(m.ms);
  if (postsEvent(m)) return;
  if (m.type === "users") {
    const refresh =
      users.length === 0 ||
      m.users.some((u) => u.avatar !== member(u.id)?.avatar);
    voiceRoomSounds(users, m.users);
    users = m.users;
    if (refresh) render(true);
    checkRoster();
    const direct = presenceDirect();
    for (const [id, p] of peers)
      if (!direct || !users.some((u) => u.id === id)) {
        p.close();
        peers.delete(id);
      }
    for (const u of users)
      if (direct && u.id !== me && !peers.has(u.id))
        peers.set(u.id, new Peer(u));
    roster();
    socialRoster();
    updateMedia();
    serverAdmin.synced();
  }
  if (m.type === "social") {
    for (const key of pendingPosts)
      if (m.meta.changes[key]?.deleted) pendingPosts.delete(key);
    applyMeta(m.meta);
    posts = posts.filter((p) => !meta.changes[keyOf(p)]?.deleted);
    if ($("inboxResults") && $("modal").open) listInbox();
    if (replyKey && meta.changes[replyKey]?.deleted) clearReply();
    roster();
    render(true);
    serverAdmin.synced();
  }
  if (m.type === "search" || m.type === "context") pastPosts.answer(m);
  if (m.type === "post") add(m);
  if (m.type === "receipt") {
    const session = me;
    setTimeout(() => {
      if (session === me && !seen.has(keyOf(m)))
        api.send({ ...m, type: "recover" });
    }, 1200);
  }
  if (m.type === "signal") {
    if (m.data?.record) recordingSignal(m.from, m.data.record);
    else peers.get(m.from)?.signal(m.data);
  }
  if (m.type === "error") notice(m.message);
});

api.onInvite((link) => {
  const show = () => {
    $("modal").close();
    mode(true);
    $("joinPassword").value = "";
    $("url").value = link;
    $("hint").textContent = prefs.hideIp
      ? tr(
          "Internet invitation · Join only if you trust the sender. The host can see your IP, other members can't. Your microphone and camera start off.",
        )
      : tr(
          "Internet invitation · Join only if you trust the sender. Members may see your IP. Your microphone and camera start off.",
        );
    if (!$("nickname").value.trim()) $("nickname").focus();
    else $("start").focus();
  };
  if ($("start").disabled && !me)
    return notice(tr("Finish connecting first, then open the invite again."));
  if (!me) return show();
  const c = modal(tr("Open another server?"));
  c.append(
    el(
      "p",
      host
        ? tr("This will stop your server and disconnect everyone.")
        : tr("Leave this server and review the new invite?"),
    ),
  );
  button(c, tr("Stay here"), () => $("modal").close());
  button(
    c,
    host ? tr("Stop hosting and review") : tr("Leave and review"),
    () => {
      leave();
      show();
    },
  );
});

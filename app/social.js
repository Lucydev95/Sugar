"use strict";
let meta, replyKey, book, chatWith;
const socialDefaults = () => ({
  text: ["general", "gaming", "off-topic"],
  voice: ["Lounge"],
  roles: {},
  changes: {},
  assets: {},
});
const member = (id) => users.find((u) => u.id === id);
const roleOf = (id) =>
  member(id)?.host ? "Owner" : meta?.roles?.[id] || "Member";
const manager = () => ["Moderator", "Owner"].includes(roleOf(me));
const sameZone = (u) => !!u?.voice && (u.zone || "Lounge") === $("zone").value;
const visibleText = (m) => meta?.changes?.[keyOf(m)]?.edited || m.text;
const safeImg = (v) =>
  typeof v === "string" &&
  /^data:image\/(png|webp|jpeg|gif);base64,[a-zA-Z0-9+/=]+$/.test(v);
function portrait(u) {
  const a = avatar(u.name);
  if (safeImg(u.avatar)) {
    a.textContent = "";
    a.style.backgroundImage = 'url("' + u.avatar + '")';
    a.style.backgroundSize = "cover";
  }
  return a;
}
function resetSocial() {
  resetInbox();
  resetFind();
  meta = socialDefaults();
  chatWith = null;
  book = {};
  clearReply();
  $("zone").replaceChildren();
  $("transfers")?.replaceChildren();
  resetFiles();
  resetClips();
  resetPosts();
}
function initSocial(data) {
  book = JSON.parse(localStorage["contacts." + me] || "{}");
  applyMeta(data || socialDefaults());
  const pf = JSON.parse(localStorage["profile." + me] || "{}");
  if (pf.status || pf.avatar || pf.banner) api.send({ type: "profile", ...pf });
}
function applyMeta(data) {
  // The host leaves out artwork that did not change.
  const { assets, icon, background } = meta;
  meta = { assets, icon, background, ...data };
  channels.splice(0, channels.length, ...meta.text);
  const current = $("zone").value,
    party = [...$("zone").querySelectorAll("[data-party]")];
  $("zone").replaceChildren(
    ...meta.voice.map((x) => new Option(x, x)),
    ...party,
  );
  if (meta.voice.includes(current) || party.some((o) => o.value === current))
    $("zone").value = current;
  $("crest").hidden = !safeImg(meta.icon);
  if (safeImg(meta.icon)) $("crest").src = meta.icon;
  $("feed").style.backgroundImage = safeImg(meta.background)
    ? 'linear-gradient(#041526bf,#041526e8),url("' + meta.background + '")'
    : "";
  tabs();
  syncBookmarks();
  roomTypeChanged();
}
$("zone").onchange = () => {
  if (mic) voiceCue([494, 740]);
  if (mic) api.send({ type: "voice", active: true, zone: $("zone").value });
  roster();
  updateMedia();
  roomTypeChanged();
};
function drawRooms() {
  $("addVoice").hidden = $("addText").hidden = !manager();
  const root = $("people");
  root.replaceChildren();
  for (const name of meta.voice) {
    const occupants = users.filter(
      (u) => u.voice && (u.zone || "Lounge") === name,
    );
    const active = !!mic && $("zone").value === name;
    const join = button(
      root,
      name,
      () => {
        if ($("voice").disabled || active) return;
        if (!serverAdmin.canJoin(name)) return serverAdmin.locked(name);
        $("zone").value = name;
        if (mic) $("zone").onchange();
        else joinVoice();
      },
      musicRoom(name) ? "music-2" : "volume-2",
    );
    join.className = "voiceRoom";
    join.dataset.room = name;
    join.title =
      (active ? "Connected" : "Join " + name) +
      (musicRoom(name) ? " · Music quality (stereo)" : "");
    join.setAttribute("aria-pressed", String(active));
    join.append(el("small", String(occupants.length)));
    serverAdmin.markVoice(join, name);
    for (const u of occupants) {
      const row = button(root, "", () => openPerson(u.id));
      row.className = "roomMember";
      row.dataset.speaker = u.id;
      row.classList.toggle("cutOff", !!peers.get(u.id)?.cutOff);
      row.append(portrait(u), el("span", u.name));
      row.oncontextmenu = (e) => {
        e.preventDefault();
        openPerson(u.id);
      };
    }
  }
}
function person(row, u) {
  row.firstChild.replaceWith(portrait(u));
  const info = el("div", null, "who");
  info.append(row.querySelector("b"));
  const line = [u.status, u.voice ? u.zone : ""].filter(Boolean).join(" · ");
  if (line) info.append(el("small", line));
  row.append(info);
  if (roleOf(u.id) !== "Member")
    row.append(
      el(
        "small",
        roleOf(u.id) === "Moderator" ? "MOD" : roleOf(u.id).toUpperCase(),
      ),
    );
  row.tabIndex = 0;
  row.setAttribute("role", "button");
  row.onclick = () => openPerson(u.id);
  row.oncontextmenu = (e) => {
    e.preventDefault();
    openPerson(u.id);
  };
  row.onkeydown = (e) => {
    if (e.key === "Enter") row.click();
  };
}
function persistContacts() {
  try {
    localStorage["contacts." + me] = JSON.stringify(book);
  } catch {
    notice("Local message storage full");
  }
}
function saveBook() {
  persistContacts();
  socialRoster();
}
function socialRoster() {
  if (!book) return;
  const count = Object.values(book).reduce(
    (n, c) => n + (c.unread || 0) + (c.state === "incoming" ? 1 : 0),
    0,
  );
  label("friends", "Friends" + (count ? " · " + count : ""), "users");
  let renamed = false;
  for (const u of users)
    if (book[u.id] && book[u.id].name !== u.name) {
      book[u.id].name = u.name;
      renamed = true;
    }
  if (renamed) persistContacts();
  if (!$("modal").open) return;
  if ($("contactList")) drawContacts($("contactList"));
  if ($("dmList")) syncConversation();
}
function contact(id) {
  return (book[id] ??= { name: member(id)?.name || "Offline", messages: [] });
}
function tellPeer(id, data) {
  const p = peers.get(id);
  if (p?.dc?.readyState !== "open") {
    notice("Waiting for peer connection");
    return false;
  }
  p.control(data);
  return true;
}
// Friends removed while they were offline hear about it when they return.
function tellRemoved(p) {
  const c = book?.[p.user.id];
  if (!c?.removed) return;
  p.control({ type: "friend", action: "remove" });
  delete c.removed;
  persistContacts();
}
function socialPacket(p, m, authenticated = false) {
  if (m.type === "private" && !authenticated) return true;
  if (!["friend", "private"].includes(m.type)) return false;
  const id = p.user.id,
    c = contact(id);
  if (m.type === "friend") {
    // The other side can miss an answer while offline, so repeat it.
    if (m.action === "request" && c.state === "friends")
      p.control({ type: "friend", action: "accept" });
    else if (m.action === "accept" && !c.state)
      p.control({ type: "friend", action: "remove" });
    else if (m.action === "request") {
      if (c.state === "sent") {
        c.state = "friends";
        p.control({ type: "friend", action: "accept" });
      } else c.state = "incoming";
    } else if (m.action === "accept" && c.state === "sent") c.state = "friends";
    else if (m.action === "remove") c.state = null;
  } else if (
    typeof m.text === "string" &&
    m.text.trim() &&
    m.text.length <= 4000
  ) {
    c.messages.push({ text: m.text, time: Date.now() });
    if (chatWith === id && $("modal").open && $("dmList")) drawDM(id);
    else c.unread = (c.unread || 0) + 1;
    alertUser({
      kind: "dm",
      from: id,
      title: "Private message from " + c.name,
      body: m.text,
      onClick: () => directChat(id),
    });
  }
  saveBook();
  return true;
}
$("friends").onclick = () => {
  const root = el("div");
  root.id = "contactList";
  modal("Friends & messages").append(root);
  drawContacts(root);
};
function drawContacts(root) {
  root.replaceChildren();
  const ids = Object.keys(book).filter(
    (id) => book[id].state || book[id].messages.length,
  );
  if (!ids.length)
    root.append(
      el(
        "p",
        "Select someone in Members to add a friend or start a private conversation.",
      ),
    );
  for (const id of ids) {
    const c = book[id];
    button(
      root,
      c.name +
        " · " +
        ({ sent: "Sent", incoming: "Request", friends: "Friend" }[c.state] ||
          "Chat") +
        " · " +
        presenceLabel(id) +
        (c.unread ? " (" + c.unread + ")" : ""),
      () => openPerson(id),
    );
  }
}
function openPerson(id) {
  if (id === me) return $("profile").click();
  const u = member(id),
    c = contact(id),
    root = modal(u?.name || c.name);
  const endings = {
    sent: "Cancel request",
    incoming: "Decline",
    friends: "Remove friend",
  };
  function unfriend() {
    c.state = null;
    c.removed = true;
    const peer = peers.get(id);
    if (peer?.dc?.readyState === "open") tellRemoved(peer);
    saveBook();
    openPerson(id);
  }
  if (safeImg(u?.banner)) {
    const pic = el("img", null, "banner");
    pic.src = u.banner;
    root.append(pic);
  }
  if (u) {
    root.append(
      portrait(u),
      el("p", u.status || ""),
      el("small", roleOf(id) + " · " + id.slice(0, 8)),
    );
    presenceProfile(root, id);
    if (serverAdmin.canPost(channel))
      button(root, "Mention in #" + channel, () => insertMention(u.name));
    const peer = peers.get(id);
    if (peer) {
      const mixer = group(root, "localMixer");
      mixer.append(el("h4", "On this device · this session"));
      slider(mixer, "level", "Voice volume", 100, peer, () => peer.levels());
      slider(mixer, "streamLevel", "Stream volume", 100, peer, () =>
        peer.levels(),
      );
      slider(mixer, "shoutLimit", "Loud voice cutoff", 100, peer, () =>
        peer.levels(),
      );
      mixer.append(
        el(
          "small",
          "Only affects what you hear from this person. Lower to block quieter peaks. Set to 0 to disable.",
        ),
      );
      const mute = toggle(mixer, "localMute", "Mute participant", peer);
      mute.addEventListener("change", () => peer.levels());
      equalizer(mixer, id);
    }
    button(root, "Copy member ID", () => api.copy(id), "copy");
    function action(title, action, state) {
      button(root, title, () => {
        if (tellPeer(id, { type: "friend", action })) {
          c.state = state;
          delete c.removed;
          saveBook();
          openPerson(id);
        }
      });
    }
    if (c.state === "incoming") action("Accept friend", "accept", "friends");
    if (c.state) button(root, endings[c.state], unfriend);
    else action("Add friend", "request", "sent");
    if (roleOf(me) === "Owner" && roleOf(id) !== "Owner") {
      const roles = el("select");
      roles.id = "role";
      for (const r of ["Member", "Moderator", "Reader"])
        roles.add(new Option(r, r));
      roles.value = roleOf(id);
      roles.onchange = () =>
        api.send({ type: "role", key: id, value: roles.value });
      root.append(el("h4", "Server role"), roles);
    }
    serverAdmin.personActions(root, id, u.name);
  } else if (c.state) button(root, endings[c.state], unfriend);
  button(root, "Private messages", () => directChat(id), "send");
}
function drawDM(id) {
  const list = $("dmList");
  list.replaceChildren();
  for (const m of contact(id).messages) {
    const entry = el("p", m.text, m.mine ? "outgoing" : "incoming");
    entry.title = new Date(m.time).toLocaleString();
    list.append(entry);
  }
  list.scrollTop = list.scrollHeight;
}
function directChat(id) {
  const c = contact(id),
    root = modal(c.name + " · Private");
  chatWith = id;
  c.unread = 0;
  saveBook();
  root.append(
    el(
      "small",
      "Only the two peers receive these messages. History stays on this device.",
    ),
  );
  const info = el("small");
  info.id = "dmSecurity";
  root.append(info);
  const list = el("div");
  list.id = "dmList";
  root.append(list);
  drawDM(id);
  const status = el("p", "Offline. Rejoin the same server to chat.");
  status.id = "dmOffline";
  root.append(status);
  const field = el("input");
  field.id = "dmText";
  field.maxLength = 4000;
  field.placeholder = "Message " + c.name;
  root.append(field);
  const send = button(
    root,
    "Send privately",
    async () => {
      const text = field.value.trim();
      if (!text || send.disabled) return;
      send.disabled = true;
      field.readOnly = true;
      try {
        if (await privateChat.send(peers.get(id), text)) {
          c.messages.push({ mine: true, text, time: Date.now() });
          field.value = "";
          if ($("dmText") === field) drawDM(id);
          saveBook();
        } else notice("Private message not sent.");
      } catch {
        notice("Private message not sent.");
      } finally {
        field.readOnly = false;
        if ($("dmText") === field) syncConversation();
      }
    },
    "send",
  );
  send.id = "dmSend";
  syncConversation();
  field.onkeydown = (e) => {
    if (e.key === "Enter") send.click();
  };
  field.focus();
}
function syncConversation() {
  const peer = peers.get(chatWith);
  const online = !!member(chatWith),
    name = contact(chatWith).name;
  $("heading").textContent = name + " · Private";
  $("dmText").placeholder = "Message " + name;
  // Keep a code that is being typed until this connection ends.
  const typed = $("verifyChange");
  if (typed && !(peer?.changed && typed.peer === peer)) typed.remove();
  if (peer?.changed && !$("verifyChange")) {
    const row = el("section");
    row.id = "verifyChange";
    row.peer = peer;
    const code = el("input");
    code.placeholder = "Enter your friend’s code from a separate call";
    row.append(code);
    button(row, "Trust verified change", () => {
      if (
        code.value.toLowerCase().replace(/\s/g, "") !==
        peer.code.replace(/\s/g, "")
      ) {
        code.setCustomValidity("Codes do not match.");
        code.reportValidity();
        return;
      }
      if (peers.get(chatWith) !== peer) return;
      localStorage["dm.pin." + me + "." + chatWith] = peer.remoteKey;
      row.replaceChildren(
        el("p", "Verified. Rejoin to connect using this key."),
      );
    });
    code.oninput = () => code.setCustomValidity("");
    $("dmSecurity").after(row);
  }
  $("dmSecurity").textContent = peer?.changed
    ? "Key changed. Sending blocked. Verify the new code with your friend by another method. " +
      peer.code
    : peer?.securityError ||
      (peer?.secure
        ? "End-to-end encrypted · Compare this code with your friend · " +
          peer.code
        : online
          ? "Waiting for encrypted chat · both peers need 0.8"
          : "");
  $("dmText").disabled = !online;
  $("dmSend").disabled = !online || !peer?.secure || $("dmText").readOnly;
  $("dmOffline").hidden = online;
}
async function picture(file, w, h) {
  if (!file.type.startsWith("image/")) throw Error("Choose a picture");
  const img = await createImageBitmap(file),
    canvas = el("canvas");
  canvas.width = w;
  canvas.height = h;
  const scale = Math.max(w / img.width, h / img.height),
    x = img.width * scale,
    y = img.height * scale;
  canvas.getContext("2d").drawImage(img, (w - x) / 2, (h - y) / 2, x, y);
  img.close();
  for (let q = 0.86; q > 0.09; q -= 0.12) {
    const data = canvas.toDataURL("image/webp", q);
    if (data.length < (w > 500 ? 85000 : 42000)) return data;
  }
  throw Error("Image is too detailed. Try another picture.");
}
function upload(root, key, title, done) {
  const input = el("input");
  input.type = "file";
  input.accept = "image/*";
  input.id = key;
  const msg = el("small");
  root.append(el("h4", title), input, msg);
  input.onchange = async () => {
    if (!input.files.length) return;
    try {
      msg.textContent = "Processing…";
      await done(input.files[0]);
      msg.textContent = "Ready";
    } catch (e) {
      msg.textContent = e.message;
    }
  };
}
$("profile").onclick = () => {
  const root = modal("My profile"),
    id = me,
    profile = JSON.parse(localStorage["profile." + me] || "{}");
  const status = el("input");
  status.id = "customStatus";
  status.maxLength = 80;
  status.value = profile.status || "";
  status.placeholder = "What are you up to?";
  root.append(el("h4", "Local server identity"), el("small", me), status);
  button(root, "Copy member ID", () => api.copy(me), "copy");
  status.before(el("h4", "Custom status"));
  for (const key of ["avatar", "banner"]) {
    const preview = el("img", null, key === "avatar" ? "avatar" : "banner");
    preview.hidden = !profile[key];
    if (safeImg(profile[key])) preview.src = profile[key];
    upload(
      root,
      key,
      key === "avatar" ? "Profile picture" : "Profile banner",
      async (f) => {
        preview.src = profile[key] = await picture(
          f,
          ...(key === "avatar" ? [112, 112] : [480, 150]),
        );
        preview.hidden = false;
      },
    );
    root.append(preview);
    button(root, "Remove " + key, () => {
      profile[key] = "";
      preview.hidden = true;
    });
  }
  button(
    root,
    "Save profile",
    () => {
      if (id !== me || root.innerText.includes("Processing…")) return;
      profile.status = status.value.trim();
      localStorage["profile." + me] = JSON.stringify(profile);
      api.send({ type: "profile", ...profile });
      $("modal").close();
    },
    "check",
  );
};
$("addText").onclick = () => manageRoom("text");
$("addVoice").onclick = () => manageRoom("voice");
$("manage").onclick = () => (manager() ? serverAdmin.open() : manageRoom());
function manageRoom(kind) {
  const root = modal(kind ? "Create " + kind + " channel" : "Server settings");
  root.append(
    el(
      "p",
      "Moderators can create channels and pin messages. Readers can listen, talk and read, but cannot post, react or upload shared artwork. The owner assigns roles from member profiles.",
    ),
  );
  if (!manager()) return;
  const name = el("input");
  name.id = "newChannel";
  name.placeholder = "Channel name";
  name.maxLength = 26;
  root.append(name);
  name.focus();
  const music = musicSwitch(root, kind);
  for (const key of kind ? [kind] : ["text", "voice"])
    button(root, "Create " + key + " channel", () => {
      const value = name.value.trim().replace(/ +/g, "-");
      if (
        !/^[\p{L}\p{N}_-]+$/u.test(value) ||
        new TextEncoder().encode(value).length > 26 ||
        meta[key].includes(value) ||
        meta[key].length >= 64
      )
        return (
          name.setCustomValidity(
            "Use a new short name with letters, numbers or dashes.",
          ),
          name.reportValidity()
        );
      api.send({ type: "channel", key, value });
      if (key === "voice" && music()) setMusic(value, true);
      $("modal").close();
    });
  name.oninput = () => name.setCustomValidity("");
}
function clearReply() {
  replyKey = null;
  $("replying").hidden = true;
}
function jump(key) {
  const target = [...$("posts").children].find((a) => a.dataset.post === key);
  if (!target) {
    const [from, id] = key.split("/");
    return pastPosts.open({ from, id });
  }
  target.scrollIntoView({ block: "center" });
  target.animate(
    [{ background: "#13daca60" }, { background: "transparent" }],
    1000,
  );
}
function decorate(a, d, m) {
  const key = keyOf(m),
    change = meta.changes[key] || {},
    text = d.querySelector("p");
  a.dataset.post = key;
  const special = postExtras(text, m);
  function send(type, value) {
    api.send({ type, id: m.id, from: m.from, value });
  }
  if (change.edited) d.querySelector("time").append(" · edited");
  if (change.pinned) d.querySelector("time").append(" · pinned");
  const original = m.reply && posts.find((p) => keyOf(p) === m.reply);
  if (original) {
    const b = button(
      d,
      "↳ " + original.name + " · " + visibleText(original).slice(0, 65),
      () => jump(m.reply),
    );
    b.className = "quote";
    text.before(b);
  }
  const parts = m.text.split(/(:[a-zA-Z0-9_-]{1,28}:)/g);
  if (parts.length > 1 && !special) {
    text.replaceChildren();
    for (const part of parts) {
      const key = part.slice(1, -1),
        asset = part.startsWith(":") && part.endsWith(":") && artwork()[key];
      if (!asset || !(safeImg(asset.src) || asset.builtin)) text.append(part);
      else {
        const img = el("img", null, "art " + asset.kind);
        img.alt = part;
        img.src = asset.src;
        text.append(img);
      }
    }
  }
  markMentions(text, m);
  const actions = el("div", null, "messageTools");
  d.append(actions);
  function tool(title, i, fn) {
    const b = button(actions, "", fn, i);
    b.title = title;
    b.setAttribute("aria-label", title);
  }
  if (serverAdmin.canPost(m.channel))
    tool("Reply", "reply", () => {
      replyKey = key;
      $("replying").hidden = false;
      $("replying").replaceChildren(
        el("span", "Replying to " + m.name + " · " + m.text.slice(0, 55)),
      );
      button($("replying"), "", clearReply, "x");
      $("message").focus();
    });
  if (roleOf(me) !== "Reader") {
    tool("React", "smile", () => {
      const root = modal("React");
      const grid = el("div", null, "grid emoji");
      root.append(grid);
      for (const v of ["👍", "❤️", "😂", "🔥", "🎉", "👀"])
        button(grid, v, () => {
          send("react", v);
          $("modal").close();
        });
    });
    if (m.from === me && !special && serverAdmin.canPost(m.channel))
      tool("Edit", "pencil", () => {
        const root = modal("Edit message"),
          field = el("textarea");
        field.value = m.text;
        field.rows = 5;
        field.maxLength = 4000;
        root.append(field);
        button(root, "Save edit", () => {
          if (field.value.trim()) {
            send("edit", field.value.trim());
            $("modal").close();
          }
        });
        field.focus();
      });
  }
  if (roleOf(me) === "Owner")
    tool("Delete message", "x", () => {
      const root = modal("Delete this message?");
      root.append(
        el(
          "p",
          "Remove this post from the channel and pinned messages for everyone?",
        ),
      );
      button(
        root,
        "Delete message",
        () => {
          send("delete");
          $("modal").close();
        },
        "x",
      ).className = "danger";
      button(root, "Cancel", () => $("modal").close());
    });
  if (manager())
    tool(change.pinned ? "Unpin" : "Pin", "pin", () => send("pin"));
  bookmarkTool(actions, m);
  for (const [emoji, who] of Object.entries(change.reactions || {})) {
    const count = Object.values(who).filter(Boolean).length;
    if (!count) continue;
    const chip = button(d, emoji + " " + count, () => send("react", emoji));
    chip.className = "reaction" + (who[me] ? " mine" : "");
    chip.disabled = roleOf(me) === "Reader";
  }
}
$("pins").onclick = () => {
  const root = modal("Pinned in #" + channel);
  for (const c of Object.values(meta.changes)) {
    const p = c.snapshot;
    if (!c.pinned || p?.channel !== channel) continue;
    const entry = el("section");
    entry.append(el("small", p.name), el("p", visibleText(p)));
    postExtras(entry.lastChild, p);
    if (posts.some((m) => keyOf(m) === keyOf(p)))
      button(entry, "Jump to message", () => {
        $("modal").close();
        $("search").value = "";
        render();
        jump(keyOf(p));
      });
    if (manager())
      button(entry, "Unpin", () => {
        api.send({ type: "pin", from: p.from, id: p.id });
        $("modal").close();
      });
    root.append(entry);
  }
  if (!root.children.length)
    root.append(el("p", "No pinned messages in this channel."));
};
function artwork() {
  const all = { ...meta.assets };
  for (const key of [
    "gg",
    "hype",
    "wow",
    "brb",
    "win",
    "hello",
    "love",
    "oops",
  ])
    all[key] = { kind: "gif", builtin: true, src: "gifs/" + key + ".gif" };
  return all;
}
$("library").onclick = () => {
  const root = modal("GIFs, stickers & emoji"),
    query = el("input"),
    grid = el("div", null, "grid artGrid");
  query.placeholder = "Search GIFs, stickers or emoji";
  root.append(query, grid);
  function refresh() {
    grid.replaceChildren();
    for (const [key, item] of Object.entries(artwork())) {
      if (
        !(key + " " + item.kind).includes(query.value.toLowerCase()) ||
        !(safeImg(item.src) || item.builtin)
      )
        continue;
      const b = button(grid, key, () => {
        const t = $("message");
        t.setRangeText(
          ":" + key + ":",
          t.selectionStart,
          t.selectionEnd,
          "end",
        );
        $("modal").close();
        t.focus();
      });
      const pic = el("img");
      pic.src = item.src;
      b.prepend(pic);
    }
  }
  query.oninput = refresh;
  refresh();
  query.focus();
  if (roleOf(me) === "Reader") return;
  const key = el("input"),
    kind = el("select");
  key.placeholder = "Short name";
  key.maxLength = 28;
  for (const k of ["emoji", "sticker", "gif"]) kind.add(new Option(k, k));
  root.append(el("h4", "Add to server"), key, kind);
  upload(root, "newArt", "Choose an image to upload", async (f) => {
    const name = key.value.trim().toLowerCase(),
      type = kind.value;
    if (!/^[a-z0-9_-]{1,28}$/.test(name) || name in artwork())
      throw Error("Enter an unused name first");
    let value;
    if (type === "gif") {
      if (f.type !== "image/gif" || f.size > 64000)
        throw Error(
          "Choose an animated GIF under 64 KB for the shared library.",
        );
      value = await new Promise((ok, no) => {
        const reader = new FileReader();
        reader.onload = () => ok(reader.result);
        reader.onerror = no;
        reader.readAsDataURL(f);
      });
    } else {
      const size = type === "emoji" ? 72 : 256;
      value = await picture(f, size, size);
    }
    api.send({ type: "asset", key: name, kind: type, value });
    $("modal").close();
  });
};

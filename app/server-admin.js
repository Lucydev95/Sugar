"use strict";
// Server settings, moderation, channel permissions, AFK and templates.
// The host enforces every rule. Hiding controls here is only a convenience.
const serverAdmin = (() => {
  const ranks = ["Reader", "Member", "Moderator", "Owner"];
  const rank = (role) => ranks.indexOf(role);
  const audience = {
    Reader: tr("Everyone"),
    Member: tr("Members and up"),
    Moderator: tr("Moderators and up"),
    Owner: tr("Only the owner"),
  };
  const pick = (levels) => levels.map((r) => [r, audience[r]]);
  const isOwner = () => roleOf(me) === "Owner";
  // Hosts on 1.0 and older only let the owner delete channels.
  const canDelete = () =>
    isOwner() || (manager() && hostHas("moderator-delete"));

  /* ---- Permissions ---- */
  const rule = (kind, name) => ({
    view: "Reader",
    send: "Member",
    join: "Reader",
    ...meta?.perms?.[kind + "/" + name],
  });
  const allows = (id, level) => rank(roleOf(id)) >= rank(level);
  const canView = (name, id = me) =>
    !!name && allows(id, rule("text", name).view);
  const canPost = (name, id = me) =>
    canView(name, id) && allows(id, rule("text", name).send);
  const canJoin = (name, id = me) => allows(id, rule("voice", name).join);
  const firstChannel = () =>
    channels.includes("general") ? "general" : channels[0];
  const locked = (name) =>
    notice(tr("{0} can join {1}.", audience[rule("voice", name).join], name));
  function lock(node, text) {
    const mark = el("span", null, "lockMark");
    mark.title = text;
    mark.setAttribute("role", "img");
    mark.setAttribute("aria-label", text);
    node.append(mark);
  }
  function markText(node, name) {
    const { view, send } = rule("text", name);
    if (view === "Reader" && send === "Member") return;
    lock(
      node,
      view === "Reader"
        ? tr("Who can post: {0}", audience[send])
        : tr(
            "Who can read: {0}. Who can post: {1}",
            audience[view],
            audience[send],
          ),
    );
  }
  function markVoice(node, name) {
    const { join } = rule("voice", name);
    if (join === "Reader") return;
    lock(node, tr("Who can join: {0}", audience[join]));
    if (canJoin(name)) return;
    node.classList.add("locked");
    node.title = tr("Locked. Who can join: {0}", audience[join]);
    node.setAttribute("aria-disabled", "true");
  }
  // Match the message box to what this role may do in the open channel.
  function composer() {
    const box = $("message"),
      open = canPost(channel);
    if (!open) {
      if (box.value) drafts.set(channel, box.value);
      box.value = "";
      clearReply();
    } else if (box.disabled && !box.value && drafts.has(channel)) {
      box.value = drafts.get(channel);
      drafts.delete(channel);
    }
    box.disabled = !open;
    for (const b of $("compose").querySelectorAll(
      "#library, #smile, #more, #record, .primary",
    ))
      b.disabled = !open;
    $("pins").disabled = !channel;
    box.placeholder = open
      ? tr("Message #{0}", channel)
      : !channel
        ? tr("No channel is open to you")
        : roleOf(me) === "Reader"
          ? tr("Your role can read here, but not post")
          : tr("Who can post here: {0}", audience[rule("text", channel).send]);
  }

  /* ---- Text helpers ---- */
  const setText = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };
  const date = (ms) =>
    new Date(ms).toLocaleString(tr.locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  function bytes(n) {
    if (!Number.isFinite(n)) return tr("Not available");
    const units = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    while (n >= 999.5 && i < 4) {
      n /= 1000;
      i++;
    }
    return (i && n < 100 ? n.toFixed(1) : Math.round(n)) + " " + units[i];
  }
  function duration(s) {
    s = Math.max(0, Math.floor(s));
    const d = Math.floor(s / 86400),
      h = Math.floor(s / 3600) % 24,
      m = Math.floor(s / 60) % 60;
    if (d) return d + " d " + h + " h";
    if (h) return tr("{0} h {1} min", h, m);
    return m ? tr("{0} min", m) : s + " s";
  }
  const reasonOf = (e) => tr.said(e.message.split("Error: ").pop());

  /* ---- Building blocks ---- */
  function field(root, title, node, id) {
    const l = el("label", title);
    node.id = id;
    l.append(node);
    root.append(l);
    return node;
  }
  function choice(items, value) {
    const s = el("select");
    for (const [v, text] of items) s.add(new Option(text, v));
    if (value !== undefined) s.value = value;
    return s;
  }
  function number(min, max) {
    const n = el("input");
    n.type = "number";
    n.min = min;
    n.max = max;
    n.step = 1;
    n.required = true;
    return n;
  }
  function submit(root, text, i) {
    const b = button(root, text, null, i);
    b.type = "submit";
    return b;
  }
  function danger(b) {
    b.classList.add("danger");
    return b;
  }
  // Follow the server's value without overwriting a choice in progress.
  function follow(node, value) {
    if (node.base === value) return;
    node.base = value;
    node.value = value;
  }
  // Reuse rows between refreshes so focus and typed text survive.
  const drawnRows = new WeakMap();
  function sync(root, items, make) {
    if (!drawnRows.has(root)) drawnRows.set(root, new Map());
    const rows = drawnRows.get(root),
      keep = new Set(items.map((i) => i.id)),
      focused = document.activeElement,
      had = root.contains(focused);
    for (const [id, row] of rows)
      if (!keep.has(id)) {
        row.node.remove();
        rows.delete(id);
      }
    let next = root.firstChild;
    for (const item of items) {
      let row = rows.get(item.id);
      if (!row) rows.set(item.id, (row = make(item)));
      row.update(item);
      if (row.node === next) next = next.nextSibling;
      else root.insertBefore(row.node, next);
    }
    if (had && document.activeElement !== focused) {
      if (focused.isConnected) focused.focus();
      else root.closest(".adminPanel")?.focus();
    }
  }
  function listOf(root, empty) {
    const list = el("div", null, "adminList"),
      none = el("p", tr("Loading…"));
    root.append(list, none);
    return (items, make) => {
      sync(list, items, make);
      setText(none, empty);
      none.hidden = items.length > 0;
    };
  }
  // A row with a title, details, buttons and room for an inline question.
  function rowOf(cls = "") {
    const node = el("section", null, "adminRow " + cls),
      line = el("div", null, "adminLine"),
      info = el("div", null, "adminInfo"),
      title = el("b"),
      detail = el("small"),
      tools = el("div", null, "adminTools"),
      extra = el("div", null, "adminExtra");
    info.append(title, detail);
    line.append(info, tools);
    node.append(line, extra);
    return { node, line, info, title, detail, tools, extra };
  }
  function confirmIn(root, text, yes, act, back) {
    root.replaceChildren(el("p", text));
    const pair = el("div", null, "adminTools");
    root.append(pair);
    const close = () => {
      root.replaceChildren();
      back?.focus();
    };
    danger(
      button(pair, yes, () => {
        close();
        act();
      }),
    );
    button(pair, tr("Cancel"), close).focus();
  }

  /* ---- Live settings window ---- */
  let view = null,
    state = null,
    waiting = null;
  const stampOf = (entry) =>
    entry ? [entry.time, entry.action, entry.target].join("/") : "";
  // Successful changes come back as the newest activity entry.
  function send(message, single = false) {
    waiting = { known: stampOf(state?.audit[0]), single };
    view?.say("");
    api.send(message);
  }
  function outcome() {
    if (!waiting) return;
    const end = state.audit.findIndex((e) => stampOf(e) === waiting.known),
      fresh = state.audit.slice(0, end < 0 ? 1 : end),
      mine = fresh.filter((e) => e.actor === me).reverse();
    if (!mine.length) return;
    // Outside the settings, older entries may be new here too.
    const text = (waiting.single ? mine.slice(-1) : mine)
      .map(sentence)
      .join(" ");
    waiting = null;
    if (view) view.say(text);
    else notice(text);
  }
  function open(first = "overview") {
    if (!manager()) return manageRoom();
    const role = roleOf(me),
      owner = role === "Owner",
      root = modal(tr("Server settings"));
    $("modal").className = "wide serverSettings";
    const bar = el("div", null, "tabs");
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-label", tr("Server settings"));
    root.append(bar);
    const info = el("small", "", "info");
    info.setAttribute("role", "status");
    const tabs = [];
    let current;
    for (const [id, title, build] of [
      ["overview", tr("Overview"), overview],
      ["channels", tr("Channels"), channelTab],
      ["members", tr("Members"), memberTab],
      ["bans", tr("Bans"), banTab],
      ["invites", tr("Invites"), inviteTab],
      ["activity", tr("Activity"), activityTab],
      owner && ["look", tr("Look"), lookTab],
      owner &&
        hostHas("handover") && ["handover", tr("Handover"), handover.tab],
      host && !handover.acting() && ["backups", tr("Backups"), backupTab],
    ].filter(Boolean)) {
      const panel = el("div", null, "options adminPanel");
      panel.id = "admin-" + id;
      panel.tabIndex = -1;
      panel.setAttribute("role", "tabpanel");
      const b = button(bar, title, () => show(id));
      b.id = "adminTab-" + id;
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", panel.id);
      panel.setAttribute("aria-labelledby", b.id);
      root.append(panel);
      tabs.push({ id, b, panel, refresh: build(panel, owner) });
    }
    root.append(info);
    bar.onkeydown = (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const i = tabs.findIndex((t) => t.id === current);
      const t = tabs[(i + step + tabs.length) % tabs.length];
      show(t.id);
      t.b.focus();
    };
    function show(id) {
      current = id;
      info.textContent = "";
      for (const t of tabs) {
        const on = t.id === id;
        t.panel.hidden = !on;
        t.b.classList.toggle("selected", on);
        t.b.setAttribute("aria-selected", String(on));
        t.b.tabIndex = on ? 0 : -1;
        if (on) t.refresh?.();
      }
    }
    const mine = (view = {
      role,
      say(text, bad = false) {
        info.textContent = text;
        info.classList.toggle("bad", bad);
      },
      // Snap controls back to the server's values after a refusal.
      revert() {
        for (const n of root.querySelectorAll("select"))
          if (n.base !== undefined) n.value = n.base;
      },
      refresh() {
        tabs.find((t) => t.id === current).refresh?.();
      },
    });
    const poll = () => {
      if (!document.hidden) api.send({ type: "admin" });
    };
    const timer = setInterval(poll, 3000);
    cleanup = () => {
      clearInterval(timer);
      if (view === mine) view = null;
    };
    show(tabs.some((t) => t.id === first) ? first : "overview");
    poll();
  }

  function overview(root) {
    const tiles = el("dl", null, "adminTiles");
    const values = {};
    for (const [key, title] of [
      ["connected", tr("People connected")],
      ["uptime", tr("Server running for")],
      ["storage", tr("Saved on disk")],
      ["in", tr("Coming in now")],
      ["out", tr("Going out now")],
      ["load", tr("Memory and processor")],
    ]) {
      const box = el("div");
      const value = el("dd", "…"),
        more = el("small");
      value.dataset.stat = key;
      value.append(more);
      box.append(el("dt", title), value);
      tiles.append(box);
      values[key] = (text, extra = "") => {
        if (value.firstChild.nodeValue !== text)
          value.firstChild.nodeValue = text;
        setText(more, extra);
      };
    }
    const table = el("table", null, "adminTable"),
      head = el("tr"),
      body = el("tbody"),
      top = el("thead");
    for (const title of [
      tr.said("Member"),
      tr("Connected"),
      tr("From them"),
      tr("To them"),
    ]) {
      const th = el("th", title);
      th.scope = "col";
      head.append(th);
    }
    top.append(head);
    table.append(top, body);
    root.append(
      tiles,
      el(
        "small",
        tr(
          "This counts only traffic passing through this server. Calls, streams and files usually go directly between people and are not included, except when a direct connection fails or a member hides their IP. Then the server passes them on.",
        ),
      ),
      el("h4", tr("Traffic by member")),
      table,
    );
    return () => {
      const s = state?.stats;
      if (!s) return;
      values.connected(String(s.connected));
      values.uptime(duration(s.uptime));
      values.storage(bytes(s.storage), tr("History and settings"));
      values.in(bytes(s.rateIn) + "/s", tr("{0} in total", bytes(s.bytesIn)));
      values.out(
        bytes(s.rateOut) + "/s",
        tr("{0} in total", bytes(s.bytesOut)),
      );
      values.load(
        bytes(s.memory ?? NaN),
        Number.isFinite(s.cpu)
          ? tr("{0}% processor", s.cpu.toFixed(1))
          : tr("Processor use not available"),
      );
      sync(body, s.peers, () => {
        const node = el("tr"),
          name = el("th"),
          cells = [name, el("td"), el("td"), el("td")];
        name.scope = "row";
        node.append(...cells);
        return {
          node,
          update(p) {
            setText(name, p.name + (p.id === me ? tr(" (you)") : ""));
            setText(cells[1], duration((Date.now() - p.since) / 1000));
            setText(cells[2], bytes(p.bytesIn));
            setText(cells[3], bytes(p.bytesOut));
          },
        };
      });
    };
  }

  function checkName(input, kind) {
    const value = input.value.trim().replace(/ +/g, "-");
    const bad =
      !/^[\p{L}\p{N}_-]+$/u.test(value) ||
      new TextEncoder().encode(value).length > 26 ||
      meta[kind].includes(value);
    input.setCustomValidity(
      bad
        ? tr("Use a new short name with letters, numbers or dashes.")
        : meta[kind].length >= 64 && !input.renaming
          ? tr("This server has the maximum number of channels.")
          : "",
    );
    return input.reportValidity() ? value : null;
  }
  function nameInput(id, title) {
    const input = el("input");
    input.id = id;
    input.maxLength = 26;
    input.placeholder = title;
    input.setAttribute("aria-label", title);
    input.addEventListener("input", () => input.setCustomValidity(""));
    return input;
  }
  function renameForm(root, kind, key, done, cancel) {
    const form = el("form", null, "adminForm"),
      input = nameInput("renameChannel", tr("New name for {0}", key));
    input.renaming = true;
    input.value = key;
    form.append(input);
    submit(form, tr("Save name"));
    button(form, tr("Cancel"), cancel);
    form.onsubmit = (e) => {
      e.preventDefault();
      if (input.value.trim() === key) return done();
      const value = checkName(input, kind);
      if (!value) return;
      send({ type: "renameChannel", kind, key, value }, !view);
      done(true);
    };
    root.replaceChildren(form);
    input.select();
    input.focus();
  }
  const deleteQuestion = (kind, key) =>
    kind === "text"
      ? tr(
          "Delete #{0}? Its messages and pins are removed for everyone. This can't be undone.",
          key,
        )
      : tr(
          "Delete {0}? Anyone in it moves to another voice room.{1}",
          key,
          meta.afk?.zone === key
            ? tr(" It is the AFK room, so inactive people are no longer moved.")
            : "",
        );
  // The same two actions from the right-click menu of a channel.
  function renameChannel(kind, key) {
    const close = () => $("modal").close(),
      root = modal(tr("Rename {0}{1}", kind === "text" ? "#" : "", key));
    renameForm(root, kind, key, close, close);
  }
  function deleteChannel(kind, key) {
    const close = () => $("modal").close(),
      root = modal(
        kind === "text" ? tr("Delete channel") : tr("Delete voice room"),
      ),
      pair = el("div", null, "adminTools");
    root.append(el("p", deleteQuestion(kind, key)), pair);
    danger(
      button(pair, tr("Delete {0}{1}", kind === "text" ? "#" : "", key), () => {
        close();
        send({ type: "deleteChannel", kind, key }, true);
      }),
    );
    button(pair, tr("Cancel"), close).focus();
  }
  function channelTab(root, owner) {
    const add = el("form", null, "adminForm"),
      name = nameInput("newChannel", tr("New channel name")),
      type = choice([
        ["text", tr("Text")],
        ["voice", tr("Voice")],
      ]);
    type.id = "newKind";
    type.setAttribute("aria-label", tr("Channel type"));
    add.append(name, type);
    submit(add, tr("Create channel"), "plus").id = "createChannel";
    add.onsubmit = (e) => {
      e.preventDefault();
      const value = checkName(name, type.value);
      if (!value) return;
      send({ type: "channel", key: type.value, value });
      name.value = "";
    };
    root.append(add);
    const lists = {};
    for (const kind of ["text", "voice"]) {
      root.append(
        el("h4", kind === "text" ? tr("Text channels") : tr("Voice rooms")),
      );
      lists[kind] = el("div", null, "adminList");
      root.append(lists[kind]);
    }
    if (!owner)
      root.append(
        el(
          "small",
          canDelete()
            ? tr("Only the owner can change who can use a channel.")
            : tr(
                "Only the owner can delete channels or change who can use them.",
              ),
        ),
      );
    root.append(musicHint());
    const afk = owner ? afkForm(root) : null;
    const saved = owner ? templateForm(root) : null;
    function make(kind, item) {
      const row = rowOf(),
        key = item.name;
      row.node.dataset.channel = kind + "/" + key;
      row.title.textContent = (kind === "text" ? "#" : "") + key;
      const rename = button(row.tools, tr("Rename"), () =>
        renameForm(
          row.extra,
          kind,
          key,
          // A sent name stays in view until the server answers.
          (sent) => sent || row.extra.replaceChildren(),
          () => {
            row.extra.replaceChildren();
            rename.focus();
          },
        ),
      );
      rename.setAttribute("aria-label", tr("Rename {0}", key));
      const selects = {};
      let remove, music;
      if (kind === "voice") {
        music = toggle(row.node, "music-" + key, tr("Music quality (stereo)"), {
          ["music-" + key]: musicRoom(key),
        });
        music.dataset.music = key;
        music.addEventListener("change", () =>
          send({ type: "music", key, value: music.checked }),
        );
        row.node.insertBefore(music.parentNode, row.extra);
      }
      if (canDelete()) {
        remove = button(row.tools, tr("Delete"), () =>
          confirmIn(
            row.extra,
            deleteQuestion(kind, key),
            tr("Delete channel"),
            () => send({ type: "deleteChannel", kind, key }),
            remove,
          ),
        );
        remove.setAttribute("aria-label", tr("Delete {0}", key));
      }
      if (owner) {
        const perms = el("div", null, "adminPerms");
        for (const [id, title, levels] of kind === "text"
          ? [
              ["view", tr("Who can read"), ranks],
              ["send", tr("Who can post"), ranks.slice(1)],
            ]
          : [["join", tr("Who can join"), ranks]]) {
          const l = el("label", title),
            s = (selects[id] = choice(pick(levels)));
          s.name = id;
          s.setAttribute("aria-label", tr("{0} in {1}", title, key));
          l.append(s);
          perms.append(l);
          s.onchange = () => {
            // Posting always needs at least the reading level.
            if (
              kind === "text" &&
              rank(selects.send.value) < rank(selects.view.value)
            ) {
              if (id === "view") selects.send.value = selects.view.value;
              else selects.view.value = selects.send.value;
            }
            send({
              type: "perms",
              kind,
              key,
              view: kind === "text" ? selects.view.value : "Reader",
              send: selects[kind === "text" ? "send" : "join"].value,
            });
          };
        }
        row.node.insertBefore(perms, row.extra);
      }
      return {
        node: row.node,
        update() {
          const r = rule(kind, key);
          for (const [id, s] of Object.entries(selects)) follow(s, r[id]);
          if (music) music.checked = musicRoom(key);
          if (!owner)
            setText(
              row.detail,
              kind === "text"
                ? tr(
                    "Read: {0} · Post: {1}",
                    audience[r.view],
                    audience[r.send],
                  )
                : tr("Join: {0}", audience[r.join]),
            );
          row.detail.hidden = owner;
          if (remove) {
            remove.disabled = meta[kind].length < 2;
            remove.title = remove.disabled
              ? kind === "text"
                ? tr("Keep at least one text channel")
                : tr("Keep at least one voice channel")
              : "";
          }
        },
      };
    }
    return () => {
      for (const kind of ["text", "voice"])
        sync(
          lists[kind],
          meta[kind].map((name) => ({ id: name, name })),
          (item) => make(kind, item),
        );
      afk?.();
      saved?.();
    };
  }
  function afkForm(root) {
    root.append(el("h4", tr("AFK room")));
    const form = el("form", null, "adminForm labelled"),
      zone = field(
        form,
        tr("Move inactive people to"),
        el("select"),
        "afkZone",
      ),
      minutes = field(form, tr("After minutes"), number(1, 120), "afkMinutes");
    root.append(
      form,
      el(
        "small",
        tr(
          "People in other voice rooms who don't speak or use Sugar for this long are moved here with their mic muted. Nobody is moved while sharing a screen.",
        ),
      ),
    );
    submit(form, tr("Save")).id = "saveAfk";
    let names, saved;
    let dirty = false;
    form.oninput = () => (dirty = true);
    zone.addEventListener("change", () => (minutes.disabled = !zone.value));
    form.onsubmit = (e) => {
      e.preventDefault();
      dirty = false;
      send({ type: "afk", key: zone.value, value: Number(minutes.value) });
    };
    return () => {
      const list = JSON.stringify(meta.voice),
        now = JSON.stringify(meta.afk ?? null);
      const value = zone.value;
      if (names !== list) {
        names = list;
        zone.replaceChildren(
          new Option(tr("Nowhere · off"), ""),
          ...meta.voice.map((x) => new Option(x, x)),
        );
        zone.value = meta.voice.includes(value) ? value : "";
      }
      if (now === saved || dirty) return;
      saved = now;
      zone.value = meta.afk?.zone || "";
      minutes.value = meta.afk?.minutes || 10;
      minutes.disabled = !zone.value;
    };
  }

  /* ---- People ---- */
  const removable = (id) => {
    const target = roleOf(id);
    return (
      !!me &&
      id !== me &&
      target !== "Owner" &&
      (isOwner() || (manager() && target !== "Moderator"))
    );
  };
  function removal(kind, id, name, back) {
    const ban = kind === "ban",
      root = modal(ban ? tr("Ban {0}?", name) : tr("Kick {0}?", name));
    const form = el("form", null, "adminDialog");
    root.append(form);
    form.append(
      el(
        "p",
        ban
          ? tr("They are disconnected and can't join again until the ban ends.")
          : tr(
              "They are disconnected now, but can come back with a working invite. Ban them to keep them out.",
            ),
      ),
    );
    const time =
      ban &&
      field(
        form,
        tr("How long"),
        choice(
          [
            [3600, tr("1 hour")],
            [86400, tr("1 day")],
            [604800, tr("7 days")],
            [2592000, tr("30 days")],
            [0, tr("Permanent")],
          ],
          "86400",
        ),
        "banTime",
      );
    const reason = field(
      form,
      tr("Reason · optional"),
      el("input"),
      "removeReason",
    );
    reason.maxLength = 200;
    reason.placeholder = tr("{0} will see this", name);
    let reset;
    if (ban) {
      if (isOwner()) {
        const l = el("label", tr("Also reset invite links"), "switch");
        reset = el("input");
        reset.type = "checkbox";
        reset.id = "banReset";
        l.append(reset);
        form.append(l);
      }
      form.append(
        el(
          "small",
          tr(
            "A ban covers this person's current Sugar profile. Someone can make a new profile, so an old invite link would let them back in. {0}",
            reset
              ? tr(
                  "Resetting stops every link shared so far. Current members stay.",
                )
              : tr(
                  "Ask the owner to reset the invite links if that is a concern.",
                ),
          ),
        ),
      );
    }
    const pair = el("div", null, "adminTools");
    form.append(pair);
    danger(submit(pair, ban ? tr("Ban") : tr("Kick"))).id = "confirmRemoval";
    button(pair, tr("Cancel"), () => (back ? back() : openPerson(id)));
    form.onsubmit = (e) => {
      e.preventDefault();
      const message = { type: kind, key: id, reason: reason.value.trim() };
      if (ban) {
        message.seconds = Number(time.value);
        message.reset = !!reset?.checked;
      }
      if (back) back();
      else $("modal").close();
      send(message);
    };
    (time || reason).focus();
  }
  function personActions(root, id, name) {
    if (!removable(id)) return;
    root.append(el("h4", tr("Moderation")));
    danger(button(root, tr("Kick"), () => removal("kick", id, name))).id =
      "kick";
    danger(button(root, tr("Ban"), () => removal("ban", id, name))).id = "ban";
  }
  function memberTab(root, owner) {
    const find = el("input");
    find.type = "search";
    find.id = "findMember";
    find.placeholder = tr("Find a member");
    find.setAttribute("aria-label", find.placeholder);
    root.append(find);
    const draw = listOf(root, tr("No matching members.")),
      more = el("small");
    root.append(more);
    const back = () => open("members");
    function make(m) {
      const row = rowOf(),
        face = el("span");
      row.node.dataset.member = m.id;
      row.line.prepend(face);
      let role;
      if (owner) {
        role = choice(ranks.slice(0, 3).map((r) => [r, tr.said(r)]));
        role.setAttribute("aria-label", tr("Role of {0}", m.name));
        role.onchange = () =>
          send({ type: "role", key: m.id, value: role.value });
        row.tools.append(role);
      }
      const act = (kind) =>
        danger(
          button(row.tools, kind === "kick" ? tr("Kick") : tr("Ban"), () =>
            removal(kind, m.id, m.name, back),
          ),
        );
      const kick = act("kick"),
        ban = act("ban");
      let drawn;
      return {
        node: row.node,
        update(m) {
          const u = member(m.id) || { name: m.name || "?" },
            look = u.name + (u.avatar || "");
          if (look !== drawn) {
            drawn = look;
            face.replaceChildren(portrait(u));
            kick.setAttribute("aria-label", tr("Kick {0}", m.name));
            ban.setAttribute("aria-label", tr("Ban {0}", m.name));
          }
          setText(row.title, m.name + (m.id === me ? tr(" (you)") : ""));
          const now = m.invisible ? m.role : roleOf(m.id);
          setText(
            row.detail,
            tr.said(now) +
              " · " +
              (m.invisible
                ? tr("Invisible, only shown here")
                : m.online
                  ? tr("Online")
                  : tr("Last seen {0}", date(m.last))) +
              (m.first ? tr(" · Joined {0}", date(m.first)) : ""),
          );
          if (role) {
            role.hidden = m.id === me || now === "Owner";
            follow(role, now);
          }
          ban.hidden = !removable(m.id) || now === "Owner";
          kick.hidden = ban.hidden || !m.online;
        },
      };
    }
    const update = () => {
      if (!state) return;
      const query = find.value.trim().toLowerCase();
      const found = state.members
        .filter((m) => (m.name + " " + m.id).toLowerCase().includes(query))
        .sort((a, b) => b.online - a.online || b.last - a.last);
      // Keep the order steady while the list is open.
      const order = (update.order ??= new Map());
      for (const m of found) if (!order.has(m.id)) order.set(m.id, order.size);
      found.sort(
        (a, b) => b.online - a.online || order.get(a.id) - order.get(b.id),
      );
      draw(found.slice(0, 100), make);
      setText(
        more,
        found.length > 100
          ? tr("Showing 100 of {0}. Search to find others.", found.length)
          : "",
      );
    };
    find.oninput = update;
    return update;
  }
  function banTab(root) {
    const draw = listOf(root, tr("Nobody is banned."));
    return () =>
      state &&
      draw(state.bans, (b) => {
        const row = rowOf(),
          why = el("small");
        row.node.dataset.ban = b.id;
        row.info.append(why);
        button(row.tools, tr("Unban"), () =>
          send({ type: "unban", key: b.id }),
        );
        return {
          node: row.node,
          update(b) {
            setText(row.title, b.name || tr("Unknown"));
            setText(
              row.detail,
              tr(
                "{0} · Banned by {1} on {2}",
                b.until ? tr("Until {0}", date(b.until)) : tr("Permanent"),
                b.byName || tr("the host"),
                date(b.time),
              ),
            );
            setText(
              why,
              b.reason ? tr("Reason: {0}", b.reason) : tr("No reason given"),
            );
          },
        };
      });
  }
  function inviteTab(root, owner) {
    if (host)
      button(
        root,
        tr("Create an invite"),
        () => $("invite").click(),
        "user-plus",
      );
    root.append(
      el(
        "small",
        tr(
          "People who already joined stay members when a link ends or is revoked.",
        ),
      ),
    );
    const draw = listOf(root, tr("No active invite links."));
    if (owner) {
      const box = el("div", null, "adminExtra");
      const reset = danger(
        button(root, tr("Reset all invite links"), () =>
          confirmIn(
            box,
            tr(
              "Every invite link shared so far stops working, including the server's main link. Current members stay and can still reconnect. Anyone new, and anyone you removed, needs a new link from you.",
            ),
            tr("Reset all links"),
            () => send({ type: "resetLinks" }),
            reset,
          ),
        ),
      );
      reset.id = "resetLinks";
      root.append(box);
    }
    return () =>
      state &&
      draw(state.invites, (i) => {
        const row = rowOf();
        row.node.dataset.invite = i.id;
        button(row.tools, tr("Revoke"), () =>
          send({ type: "revokeInvite", key: i.id }),
        ).setAttribute(
          "aria-label",
          tr("Revoke {0}", i.label || tr("unnamed link")),
        );
        return {
          node: row.node,
          update(i) {
            setText(row.title, i.label || tr("Unnamed link"));
            setText(
              row.detail,
              (i.kind === "internet" ? tr("Internet") : tr("Direct")) +
                " · " +
                (i.max
                  ? tr("Used {0} of {1}", i.uses, i.max)
                  : tr.count(i.uses, "Used {0} time", "Used {0} times")) +
                " · " +
                (i.expires
                  ? tr("Expires {0}", date(i.expires))
                  : tr("No expiry")),
            );
          },
        };
      });
  }

  /* ---- Activity ---- */
  function sentence(e) {
    const own = e.actor === me || (e.actor === "host" && host),
      who = own ? tr("You") : e.actor === "host" ? tr("The host") : e.actorName,
      name = e.targetName || tr("someone"),
      more = String(e.detail || ""),
      [kind] = String(e.target || "").split("/"),
      place = kind === "text" ? "#" + name : name,
      named = e.targetName ? " “" + e.targetName + "”" : "";
    switch (e.action) {
      case "kick":
        return tr(
          "{0} kicked {1}.{2}",
          who,
          name,
          more && tr(" Reason: {0}", more),
        );
      case "ban": {
        const [, time, , reason] = /^([^:]*)(: ([^]*))?$/.exec(more) || [];
        const seconds = /^(\d+) s$/.exec(time || "")?.[1];
        return tr(
          "{0} banned {1}{2}.{3}",
          who,
          name,
          seconds
            ? tr(" for {0}", span(Number(seconds)))
            : time === "Permanent"
              ? tr(" permanently")
              : "",
          reason ? tr(" Reason: {0}", reason) : "",
        );
      }
      case "unban":
        return tr("{0} unbanned {1}.", who, name);
      case "role":
        return tr(
          "{0} made {1} a {2}.",
          who,
          name,
          tr.said(more).toLowerCase(),
        );
      case "channel.create":
        return tr("{0} created {1}.", who, place);
      case "channel.rename":
        return tr(
          "{0} renamed {1} to {2}{3}.",
          who,
          place,
          kind === "text" ? "#" : "",
          more,
        );
      case "channel.delete":
        return tr("{0} deleted {1}.", who, place);
      case "perms": {
        const level = (key) =>
          audience[new RegExp(key + " (\\w+)").exec(more)?.[1]];
        const rules = [
          ["view", tr("Read")],
          ["send", tr("Post")],
          ["join", tr("Join")],
        ]
          .filter(([key]) => level(key))
          .map(([key, title]) => title + ": " + level(key).toLowerCase() + ".");
        return [tr("{0} changed who can use {1}.", who, place), ...rules].join(
          " ",
        );
      }
      case "music":
        return more === "Off"
          ? tr("{0} turned music quality off in {1}.", who, name)
          : tr("{0} turned music quality on in {1}.", who, name);
      case "afk":
        return more === "Off"
          ? tr("{0} turned off the AFK room.", who)
          : tr("{0} set {1} as the AFK room after {2}.", who, name, more);
      case "invite.create": {
        const [, type, max, life] =
          /^(\w+), max uses (\d+), lifetime (\d+) s$/.exec(more) || [];
        return (
          (type === "internet"
            ? tr("{0} created an internet invite link{1}.", who, named)
            : tr("{0} created a direct invite link{1}.", who, named)) +
          (Number(max)
            ? " " + tr.count(Number(max), "Up to {0} use.", "Up to {0} uses.")
            : "") +
          (Number(life) ? tr(" Expires after {0}.", span(Number(life))) : "")
        );
      }
      case "invite.revoke":
        return tr(
          "{0} revoked the invite link{1}.",
          who,
          named || tr(" with no name"),
        );
      case "handover.add":
        return tr("{0} asked {1} to be a stand-in host.", who, name);
      case "handover.accept":
        return tr("{0} is now a stand-in host.", name);
      case "handover.decline":
        return tr("{0} does not want to be a stand-in host.", name);
      case "handover.remove":
        return tr("{0} removed {1} as a stand-in host.", who, name);
      case "handover.first":
        return tr("{0} made {1} the first stand-in host.", who, name);
      case "links.reset":
        return tr("{0} reset all invite links.", who);
      case "message.delete":
        return tr(
          "{0} deleted a message from {1}{2}.",
          who,
          name,
          more ? tr(" in #{0}", more) : "",
        );
      case "poll.close":
        return tr(
          "{0} closed a poll from {1}{2}.",
          who,
          name,
          more ? tr(" in #{0}", more) : "",
        );
      case "event.edit":
      case "event.cancel":
        return e.action === "event.edit"
          ? tr("{0} changed the event “{1}” from {2}.", who, more, name)
          : tr("{0} cancelled the event “{1}” from {2}.", who, more, name);
      case "emoji.delete":
        return tr(
          "{0} deleted :{1}:{2}.",
          who,
          name,
          more && tr(" added by {0}", more),
        );
      case "emoji.rename":
        return tr("{0} renamed :{1}: to :{2}:.", who, name, more);
      case "theme":
        return tr(
          "{0} changed the server {1}.",
          who,
          tr.said(e.targetName || "look"),
        );
      case "member.join":
        return tr("{0} joined the server.{1}", name, more && " " + via(more));
    }
    return who + " · " + e.action;
  }
  const span = (s) => {
    if (s % 86400 === 0) return tr.count(s / 86400, "{0} day", "{0} days");
    if (s % 3600 === 0) return tr.count(s / 3600, "{0} hour", "{0} hours");
    return tr.count(Math.round(s / 60), "{0} minute", "{0} minutes");
  };
  const via = (text) =>
    text.startsWith("Invite")
      ? text.slice(7)
        ? tr("Used the link “{0}”.", text.slice(7))
        : tr("Used an unnamed link.")
      : tr("Used the main link.");
  function activityTab(root) {
    root.append(
      el(
        "small",
        tr("The latest 200 changes. Only moderators and the owner see this."),
      ),
    );
    const draw = listOf(root, tr("Nothing has happened yet."));
    return () => {
      if (!state) return;
      const same = new Map();
      draw(
        // Entries have no ID, so number identical ones from the oldest up.
        state.audit
          .toReversed()
          .map((e) => {
            const key = [stampOf(e), e.actor, e.detail].join("/"),
              n = same.get(key) || 0;
            same.set(key, n + 1);
            return { ...e, id: key + "#" + n };
          })
          .reverse(),
        (e) => {
          const node = el("p", null, "adminEvent");
          const when = el("time", date(e.time));
          when.dateTime = new Date(e.time).toISOString();
          node.append(when, el("span", sentence(e)));
          return { node, update() {} };
        },
      );
    };
  }

  function lookTab(root) {
    for (const key of ["icon", "background"]) {
      upload(
        root,
        "server-" + key,
        key === "icon" ? tr("Server icon") : tr("Server background"),
        async (f) =>
          api.send({
            type: "theme",
            key,
            value: await picture(
              f,
              ...(key === "icon" ? [100, 100] : [960, 540]),
            ),
          }),
      );
      $("server-" + key).setAttribute(
        "aria-label",
        key === "icon"
          ? tr("Choose server icon")
          : tr("Choose server background"),
      );
      button(
        root,
        key === "icon" ? tr("Clear icon") : tr("Clear background"),
        () => api.send({ type: "theme", key, value: "" }),
      );
    }
  }

  /* ---- Backups ---- */
  function backupTab(root) {
    root.append(
      el(
        "p",
        tr(
          "Encrypted copies of this server: its keys, messages, roles and settings. Anyone with a copy and its password can host this server, so keep both private.",
        ),
      ),
    );
    let plan = null,
      dirty = false,
      busy = false,
      loaded = false;
    const form = el("form", null, "adminBackup"),
      model = { backupEnabled: false },
      enabled = toggle(
        form,
        "backupEnabled",
        tr("Back up automatically while Sugar is open"),
        model,
      ),
      pair = group(form),
      hours = field(
        pair,
        tr("Hours between backups"),
        number(1, 720),
        "backupHours",
      ),
      keep = field(pair, tr("Copies to keep"), number(1, 100), "backupKeep");
    hours.value = 24;
    keep.value = 7;
    const folder = el("div", null, "adminLine"),
      where = el("div", null, "adminInfo"),
      dir = el("small", tr("No folder chosen"));
    dir.id = "backupDir";
    where.append(el("b", tr("Folder")), dir);
    folder.append(where);
    const chooser = button(folder, tr("Choose folder"), async () => {
      await work(async () => {
        const next = await api.chooseBackupDir(plan?.id);
        if (next) {
          plan = next;
          say(tr("Folder chosen."));
        }
      });
    });
    form.append(folder);
    const pass = passwordBox(
        form,
        "backupPass",
        tr("Backup password · 10+ characters"),
      ),
      note = el("small");
    note.id = "backupNote";
    form.append(note);
    const last = el("p", tr("Loading…"));
    last.id = "backupLast";
    const pairs = el("div", null, "adminTools");
    const save = submit(pairs, tr("Save backup settings"));
    save.id = "saveBackup";
    save.classList.add("primary");
    const now = button(pairs, tr("Back up now"), () =>
      work(async () => {
        say(tr("Backing up…"));
        plan = await api.backupNow(plan.id);
        say(tr("Backup saved."));
      }),
    );
    now.id = "backupNow";
    form.append(pairs, last);
    root.append(form);
    const say = (text, bad) => {
      if (form.isConnected) view?.say(text, bad);
    };
    form.oninput = () => (dirty = true);
    async function work(fn) {
      if (busy) return;
      busy = true;
      chooser.disabled = save.disabled = now.disabled = true;
      try {
        await fn();
      } catch (e) {
        say(reasonOf(e), true);
      } finally {
        busy = false;
        chooser.disabled = save.disabled = false;
        await load();
      }
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      if (!plan?.dir) return say(tr("Choose a backup folder first."), true);
      if (pass.value && pass.value.length < 10)
        return say(
          tr("Use at least 10 characters for the backup password."),
          true,
        );
      work(async () => {
        const next = {
          id: plan.id,
          enabled: enabled.checked,
          hours: Number(hours.value),
          keep: Number(keep.value),
        };
        if (pass.value) next.pass = pass.value;
        plan = await api.setBackupPlan(next);
        pass.value = "";
        dirty = false;
        say(tr("Backup settings saved."));
      });
    };
    function draw() {
      if (plan && !dirty) {
        enabled.checked = plan.enabled;
        hours.value = plan.hours;
        keep.value = plan.keep;
      }
      setText(dir, plan?.dir || tr("No folder chosen"));
      dir.title = plan?.dir || "";
      now.disabled = busy || !plan?.dir;
      pass.placeholder = plan?.remembered
        ? tr("Saved · leave empty to keep it")
        : "";
      setText(
        note,
        tr(
          "If you lose this password, the backups can't be opened. {0}",
          !plan
            ? ""
            : plan.remembered
              ? tr("It is stored in this computer's protected storage.")
              : tr(
                  "This computer can't store it securely, so enter it again each time you open Sugar. Automatic backups pause until you do.",
                ),
        ),
      );
      setText(
        last,
        (plan?.last
          ? tr(
              "Last backup: {0}{1}",
              date(plan.last),
              plan.lastFile ? " · " + plan.lastFile : "",
            )
          : tr("No backup yet.")) +
          (plan?.error ? "\n" + tr.said(plan.error) : ""),
      );
    }
    async function load() {
      try {
        const next = await api.backupPlan();
        if (busy || !form.isConnected) return;
        plan = next || plan;
        loaded = true;
        draw();
      } catch (e) {
        if (!loaded)
          setText(last, tr("Backups are not available. {0}", reasonOf(e)));
      }
    }
    return () => void load();
  }

  /* ---- Templates ---- */
  const only = (send, view = "Reader") => ({ view, send });
  const builtin = {
    Gaming: {
      text: ["general", "find-a-team", "clips", "strategy"],
      voice: ["Lobby", "Squad-1", "Squad-2", "AFK"],
      perms: {},
      afk: { zone: "AFK", minutes: 15 },
    },
    Friends: {
      text: ["general", "photos", "plans"],
      voice: ["Lounge", "Movie-night"],
      perms: {},
    },
    Study: {
      text: ["general", "announcements", "questions", "resources"],
      voice: ["Library", "Group-1", "Group-2", "Break-room"],
      perms: { "text/announcements": only("Moderator") },
    },
    Community: {
      text: [
        "general",
        "rules",
        "announcements",
        "introductions",
        "moderators",
      ],
      voice: ["Lounge", "Events", "Staff", "AFK"],
      perms: {
        "text/rules": only("Moderator"),
        "text/announcements": only("Moderator"),
        "text/moderators": only("Moderator", "Moderator"),
        "voice/Staff": { join: "Moderator" },
      },
      afk: { zone: "AFK", minutes: 30 },
    },
  };
  function savedTemplates() {
    try {
      const list = JSON.parse(localStorage.serverTemplates || "[]");
      return list.filter(
        (t) =>
          typeof t?.name === "string" &&
          Array.isArray(t.text) &&
          Array.isArray(t.voice),
      );
    } catch {
      return [];
    }
  }
  function storeTemplates(list) {
    localStorage.serverTemplates = JSON.stringify(list);
    drawTemplates();
  }
  function drawTemplates() {
    const s = $("template"),
      value = s.value,
      saved = savedTemplates();
    s.replaceChildren(new Option(tr("Standard"), ""));
    for (const name of Object.keys(builtin))
      s.add(new Option(tr.said(name), "builtin/" + name));
    if (saved.length) {
      const own = el("optgroup");
      own.label = tr("Saved");
      for (const { name } of saved)
        own.append(new Option(name, "saved/" + name));
      s.append(own);
    }
    s.value = value;
    if (s.selectedIndex < 0) s.value = "";
  }
  drawTemplates();
  // Only for a new server. Undefined keeps the standard channels.
  function template() {
    const [kind, ...rest] = $("template").value.split("/"),
      name = rest.join("/");
    const t =
      kind === "builtin"
        ? builtin[name]
        : savedTemplates().find((t) => t.name === name);
    if (!t) return undefined;
    const { text, voice, perms = {}, afk, music } = t;
    return {
      text,
      voice,
      perms,
      ...(afk ? { afk } : {}),
      ...(music ? { music } : {}),
    };
  }
  function templateForm(root) {
    root.append(el("h4", tr("Save as template")));
    const form = el("form", null, "adminForm"),
      name = el("input"),
      list = el("div", null, "adminList");
    name.id = "templateName";
    name.maxLength = 40;
    name.required = true;
    name.placeholder = tr("Template name");
    name.setAttribute("aria-label", name.placeholder);
    form.append(name);
    submit(form, tr("Save template")).id = "saveTemplate";
    root.append(
      form,
      el(
        "small",
        tr(
          "Saves the channels, permissions, music quality and AFK room on this device for new servers. Messages, members and keys are never included.",
        ),
      ),
      list,
    );
    form.onsubmit = (e) => {
      e.preventDefault();
      const title = name.value.trim();
      if (!title) return;
      const perms = {};
      for (const kind of ["text", "voice"])
        for (const key of meta[kind]) {
          const { view, send, join } = rule(kind, key);
          if (kind === "voice" && join !== "Reader")
            perms["voice/" + key] = { join };
          if (kind === "text" && (view !== "Reader" || send !== "Member"))
            perms["text/" + key] = { view, send };
        }
      const next = {
        name: title,
        text: [...meta.text],
        voice: [...meta.voice],
        perms,
      };
      if (meta.afk)
        next.afk = { zone: meta.afk.zone, minutes: meta.afk.minutes };
      const music = meta.voice.filter((name) => musicRoom(name));
      if (music.length)
        next.music = Object.fromEntries(music.map((name) => [name, true]));
      const others = savedTemplates().filter((t) => t.name !== title),
        replaced = others.length < savedTemplates().length;
      try {
        storeTemplates([...others, next]);
      } catch {
        return view.say(
          tr("Could not save the template on this device."),
          true,
        );
      }
      name.value = "";
      view.say(replaced ? tr("Template replaced.") : tr("Template saved."));
      update();
    };
    const update = () =>
      sync(
        list,
        savedTemplates().map((t) => ({ ...t, id: t.name })),
        (t) => {
          const row = rowOf();
          row.node.dataset.template = t.name;
          row.title.textContent = t.name;
          button(row.tools, tr("Delete"), () => {
            storeTemplates(savedTemplates().filter((x) => x.name !== t.name));
            update();
            view.say(tr("Template deleted."));
          }).setAttribute("aria-label", tr("Delete template {0}", t.name));
          return {
            node: row.node,
            update: (t) =>
              setText(
                row.detail,
                tr("{0} text · {1} voice", t.text.length, t.voice.length),
              ),
          };
        },
      );
    return update;
  }

  /* ---- Invite form ---- */
  function inviteOptions(root, lifetime) {
    const box = el("div", null, "inviteOptions"),
      uses = el("select"),
      name = el("input");
    root.append(el("h4", tr("Link options")), box);
    field(box, tr("Expires after"), lifetime, "lifetime");
    for (const n of [0, 1, 5, 10, 25, 100])
      uses.add(new Option(n ? String(n) : tr("Unlimited"), n));
    field(box, tr("Maximum uses"), uses, "maxUses");
    field(box, tr("Name · optional"), name, "inviteName");
    name.maxLength = 40;
    name.placeholder = tr("Only shown in server settings");
    return { uses, name };
  }

  /* ---- Events from the host ---- */
  function removed(m) {
    const title = me ? $("server").textContent : "",
      joined = !!me,
      banned = m.type === "banned" || m.banned === true;
    leave();
    mode(true);
    const root = modal(banned ? tr("You are banned") : tr("You were removed"));
    const where = title || tr("this server");
    root.append(
      el(
        "p",
        banned
          ? joined
            ? tr("A moderator banned you from {0}.", where)
            : tr("You can't join {0} because you are banned.", where)
          : tr(
              "A moderator removed you from {0}. You can come back with a working invite.",
              where,
            ),
      ),
      el(
        "p",
        m.reason ? tr("Reason: {0}", m.reason) : tr("No reason was given."),
      ),
    );
    if (banned)
      root.append(
        el(
          "p",
          m.until
            ? tr("The ban ends {0}.", date(m.until))
            : tr("The ban is permanent."),
        ),
      );
    button(root, tr("Close"), () => $("modal").close());
  }
  function changed({ op, kind, from, to }) {
    if (kind === "text") findMoved(from, op === "delete" ? null : to);
    const gone = op === "delete",
      list = kind === "text" ? channels : meta.voice,
      at = list.indexOf(from);
    if (kind === "voice") {
      if (gone) return;
      // Keep callers connected until the new names arrive.
      if (at >= 0) list[at] = to;
      for (const o of $("zone").options)
        if (o.value === from) o.value = o.textContent = to;
      for (const u of users) if (u.zone === from) u.zone = to;
      if (meta.music?.[from]) {
        delete meta.music[from];
        meta.music[to] = true;
      }
      return roster();
    }
    if (at >= 0) gone ? list.splice(at, 1) : (list[at] = to);
    if (meta.text !== list) meta.text = [...list];
    if (gone) {
      for (const p of posts)
        if (p.channel === from) pendingPosts.delete(keyOf(p));
      posts = posts.filter((p) => p.channel !== from);
      if (channel === from) $("message").value = "";
      drafts.delete(from);
    } else {
      for (const p of posts) if (p.channel === from) p.channel = to;
      for (const c of Object.values(meta.changes))
        if (c.snapshot?.channel === from) c.snapshot.channel = to;
      if (drafts.has(from)) {
        drafts.set(to, drafts.get(from));
        drafts.delete(from);
      }
      popouts.renamed(from, to);
      noteRecorder.renamed(from, to);
      pollRenamed(from, to);
    }
    if (channel === from) {
      if (gone) {
        select(firstChannel(), true);
        notice(tr("#{0} was deleted.", from));
      } else {
        channel = to;
        showChannel(to);
        composer();
      }
    }
    tabs();
  }
  function moved(zone) {
    if (!mic) return;
    if (zone === null) {
      hangup();
      return notice(
        tr("You left voice because that room is closed to your role."),
      );
    }
    const same = $("zone").value === zone;
    if (![...$("zone").options].some((o) => o.value === zone))
      $("zone").add(new Option(zone, zone));
    $("zone").value = zone;
    roster();
    updateMedia();
    roomTypeChanged();
    if (!same) notice(tr("You were moved to {0}.", zone));
  }
  function history(next) {
    // Channels already on screen keep their unread marks. Older messages in a
    // channel that has just opened up count as read, as they do when joining.
    const familiar = new Set(posts.map((p) => p.channel)),
      old = seen;
    posts = next.filter((p) => !meta.changes[keyOf(p)]?.deleted);
    seen = new Set(posts.map(keyOf));
    for (const p of posts)
      if (
        !old.has(keyOf(p)) &&
        p.from !== me &&
        p.channel !== channel &&
        familiar.has(p.channel)
      )
        pendingPosts.add(keyOf(p));
    for (const key of pendingPosts)
      if (!seen.has(key)) pendingPosts.delete(key);
    if (replyKey && !seen.has(replyKey)) clearReply();
    tabs();
    render(true);
    if ($("inboxResults") && $("modal").open) listInbox();
    synced();
  }
  // Runs after every roster or server update.
  function synced() {
    if (!me) return;
    if (channel ? !channels.includes(channel) : channels.length) {
      const lost = channel;
      if (lost && $("message").value) drafts.set(lost, $("message").value);
      select(firstChannel(), true);
      if (lost) notice(tr("#{0} is no longer open to you.", lost));
    }
    composer();
    channelMenu.check();
    if (!view) return;
    if (view.role !== roleOf(me)) {
      $("modal").close();
      notice(tr("Your role changed."));
    } else view.refresh();
  }
  function event(m) {
    if (m.type === "welcome") state = waiting = null;
    if (m.type === "banned" || m.type === "kicked") removed(m);
    else if (m.type === "links") {
      if (host) host.invite = m.invite;
    } else if (!me) return false;
    else if (m.type === "admin") {
      state = m;
      view?.refresh();
      outcome();
    } else if (m.type === "channels") changed(m);
    else if (m.type === "moved") moved(m.zone);
    else if (m.type === "history") history(m.posts);
    else if (m.type === "error") {
      waiting = null;
      if (!view) return false;
      view.revert();
      view.say(tr.said(m.message), true);
    } else return false;
    return true;
  }

  /* ---- AFK ---- */
  let active = performance.now(),
    awayText = "";
  function present() {
    active = performance.now();
    if (awayText) {
      notice(awayText);
      awayText = "";
    }
  }
  for (const type of [
    "pointerdown",
    "pointermove",
    "keydown",
    "wheel",
    "click",
  ])
    document.addEventListener(type, (e) => e.isTrusted && present(), {
      capture: true,
      passive: true,
    });
  // Read the existing speaking indicator. Never treat a missing one as silence.
  function speaking() {
    try {
      return talkingUntil.has(me);
    } catch {
      return true;
    }
  }
  function watchAway() {
    const afk = meta?.afk;
    if (!me || !mic) awayText = "";
    if (
      !me ||
      !mic ||
      !afk?.zone ||
      display ||
      $("zone").value === afk.zone ||
      // Party rooms are temporary and look after themselves.
      !meta.voice.includes($("zone").value) ||
      !canJoin(afk.zone) ||
      !meta.voice.includes(afk.zone) ||
      speaking()
    ) {
      active = performance.now();
      return;
    }
    if (performance.now() - active < afk.minutes * 60000) return;
    active = performance.now();
    $("zone").value = afk.zone;
    $("zone").onchange();
    if ($("mic").getAttribute("aria-pressed") !== "true") $("mic").click();
    awayText = tr(
      "You were inactive, so you moved to {0} and your mic is muted.",
      afk.zone,
    );
    notice(awayText);
  }
  duringCall(250, watchAway, () => {
    active = performance.now();
    awayText = "";
  });

  return {
    open,
    event,
    present,
    synced,
    composer,
    firstChannel,
    canView,
    canPost,
    canJoin,
    canDelete,
    renameChannel,
    deleteChannel,
    locked,
    markText,
    markVoice,
    personActions,
    inviteOptions,
    template,
  };
})();

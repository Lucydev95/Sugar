"use strict";
// Host handover: choosing stand-ins, following the server to another computer, and the
// button that shows who hosts. The work happens in handover-main.js and the room server.
const handover = (() => {
  // What the server last said, see hand_state in core/src/handover.rs.
  let state = null,
    // What to restore after following the server.
    back = null,
    // Needed again after this computer has hosted for a while.
    password,
    invite,
    asked = "";
  const reasonOf = (e) => e.message.split("Error: ").pop();
  const hosting = () => !!host && state?.hosting === me;
  const owner = () => state?.you === "owner";
  const away = () => !!state?.on && state.hosting !== state.owner;
  const danger = (b) => (b.classList.add("danger"), b);
  // Someone with a full copy, the owner first.
  function next() {
    if (!hosting() || !state.on) return null;
    if (state.away?.online && state.away.copied) return state.away;
    return (
      (state.helpers || []).find((h) => h.online && h.copied && h.id !== me) ||
      null
    );
  }

  /* ---- Following the server ---- */
  function closed(m) {
    const { follow } = m;
    if (!follow) return false;
    if (follow.closed != null) {
      leave();
      notice((follow.closed || "The host") + " stopped the server.");
      return true;
    }
    if (me)
      back = {
        since: Date.now(),
        kept: recovery.carry(),
        voice: mic ? { zone: $("zone").value, muted } : null,
      };
    if (lastInvite) {
      invite = lastInvite;
      password = lastPassword;
    }
    const secret = password;
    leave(true);
    password = secret;
    const c = modal(
      follow.open ? "Your PC is taking over" : "Finding the server…",
    );
    c.append(
      el(
        "p",
        follow.open
          ? "The server opens here in a moment. Everyone else follows by themselves."
          : follow.name
            ? "The server is moving to " + follow.name + "'s PC."
            : "The host is gone. Sugar is looking for the PC that takes over. This can take a minute.",
      ),
    );
    let pending = true;
    button(c, "Cancel", () => $("modal").close());
    cleanup = () => {
      if (!pending) return;
      pending = false;
      back = null;
      api.giveUp();
      api.stop();
      keepInvite(invite);
    };
    const found = follow.open ? Promise.resolve(follow.open) : api.follow();
    found
      .catch(() => null)
      .then((target) => {
        if (!pending) return;
        pending = false;
        $("modal").close();
        if (target) return enter(target);
        back = null;
        api.stop();
        keepInvite(invite);
        notice("Nobody is hosting this server right now. Try again later.");
      });
    return true;
  }
  function enter(target) {
    mode(!!target.invite);
    lastInvite = target.invite;
    lastPassword = target.invite ? password : undefined;
    return start({ ...target, password: lastPassword, follow: true }, true);
  }
  // A try that failed. The server can still turn up, so keep looking.
  function failed() {
    if (!back) return false;
    return closed({ follow: { name: "" } });
  }
  function arrived() {
    const old = back;
    back = null;
    if (!old) return;
    recovery.restore(old.kept);
    const zone = old.voice?.zone;
    let text = away()
      ? state.hosting === me
        ? "Your PC hosts the server now."
        : (state.hostingName || "Someone else") + " hosts the server now."
      : hosting()
        ? "Your PC hosts the server now."
        : "You are back in the server.";
    // Only a short break counts as the same call.
    if (
      zone &&
      Date.now() - old.since < 90000 &&
      meta.voice.includes(zone) &&
      serverAdmin.canJoin(zone)
    ) {
      $("zone").value = zone;
      joinVoice(old.voice.muted);
      text += " You are back in " + zone + ".";
    }
    notice(text);
  }

  /* ---- The button below the server name ---- */
  function draw() {
    const b = $("handover");
    let text = "";
    if (me && state) {
      if (state.you === "asked") text = "Can you stand in?";
      else if (away() && owner()) text = "Take hosting back";
      else if (away() && hosting()) text = "You are hosting";
      else if (state.you === "ready") text = "You are a stand-in";
    }
    b.hidden = !text;
    if (text) label("handover", text, "server");
    if (!me) return;
    const who = away() ? state.hostingName || "a stand-in" : "";
    $("status").textContent = hosting()
      ? who
        ? "●  Hosting for " + (state.ownerName || "the owner")
        : "●  Hosting locally"
      : who
        ? "●  Hosted by " + who
        : "●  Connected";
  }
  $("handover").onclick = () => {
    if (state?.you === "asked") return consent();
    if (away() && owner()) return takeBack();
    if (away() && hosting()) return standing();
    if (state?.you === "ready") return helping();
  };
  const op = (name, more) => api.send({ type: "handover", op: name, ...more });
  function consent() {
    const who = state.ownerName || "The owner",
      c = modal("Stand in for " + who + "?");
    for (const text of [
      who +
        " would like your PC to keep this server running when their PC is off.",
      "Your PC then keeps a copy of the whole server: messages, voice messages, members and the server's keys. It is stored on your disk without a password, and it stays up to date while you are connected.",
      "When you take over, the server uses your internet connection, and it stops when you close Sugar and nobody else can take over. Members of this server can see your PC's address in your home network.",
      "You can stop at any time. The copy is deleted then.",
    ])
      c.append(el("p", text));
    button(c, "No thanks", () => {
      op("decline");
      $("modal").close();
    });
    const yes = button(c, "Yes, stand in", () => {
      op("accept");
      $("modal").close();
      notice("Thanks. Your PC is copying the server now.");
    });
    yes.className = "primary";
    yes.id = "standIn";
  }
  function helping() {
    const c = modal("You are a stand-in");
    c.append(
      el(
        "p",
        "Your PC keeps a copy of this server and takes over when " +
          (state.ownerName || "the owner") +
          "'s PC is gone. Keep Sugar open for that.",
      ),
    );
    danger(
      button(c, "Stop and delete the copy", () => {
        op("decline");
        $("modal").close();
        notice("You are no longer a stand-in. The copy is deleted.");
      }),
    ).id = "standDown";
  }
  function takeBack() {
    const c = modal("Take hosting back?");
    c.append(
      el(
        "p",
        (state.hostingName || "A stand-in") +
          " is hosting right now. Everyone reconnects for a few seconds when the server moves to your PC. Calls continue after that, streams have to be started again.",
      ),
    );
    button(c, "Not now", () => $("modal").close());
    const b = button(c, "Take hosting back", () => {
      op("take");
      $("modal").close();
      notice("Moving the server to your PC…");
    });
    b.className = "primary";
    b.id = "takeBack";
  }
  function standing() {
    const c = modal("Your PC is hosting"),
      to = next();
    c.append(
      el(
        "p",
        "You are standing in for " +
          (state.ownerName || "the owner") +
          ". They can take hosting back at any time. " +
          (to
            ? "When you leave, " + to.name + " takes over."
            : "Nobody else can take over right now, so the server stops when you leave."),
      ),
    );
    if (to)
      button(c, "Hand over to " + to.name + " now", () => {
        op("give", { key: to.id });
        $("modal").close();
        notice("Moving the server to " + to.name + "'s PC…");
      }).id = "handNow";
  }

  /* ---- Leaving as the host ---- */
  function exit() {
    const to = next();
    if (!to) return false;
    const c = modal("Leave the server?");
    c.append(
      el(
        "p",
        to.name +
          " can keep the server running. Everyone reconnects for a few seconds.",
      ),
    );
    const status = el("small");
    status.setAttribute("role", "status");
    const give = button(
      c,
      "Hand over to " + to.name + " and leave",
      async () => {
        give.disabled = stop.disabled = true;
        status.textContent = "Handing over…";
        try {
          await api.giveServer(to.id);
          leave();
          notice(to.name + " hosts the server now.");
        } catch (e) {
          give.disabled = stop.disabled = false;
          status.textContent = reasonOf(e);
        }
      },
      "log-out",
    );
    give.className = "primary";
    give.id = "giveAndLeave";
    const stop = danger(
      button(c, "Stop the server for everyone", async () => {
        give.disabled = stop.disabled = true;
        await api.closeServer().catch(() => {});
        leave();
      }),
    );
    stop.id = "stopForAll";
    c.append(status);
    return true;
  }

  /* ---- Server settings ---- */
  function tab(root) {
    root.append(
      el(
        "p",
        "Choose up to three people whose PCs keep this server running when yours is off. They take over in this order, and you can take hosting back at any time.",
      ),
    );
    const list = el("div", null, "adminList");
    list.id = "standIns";
    root.append(list);
    const line = el("div", null, "handoverAdd"),
      who = el("select");
    who.id = "standInChoice";
    who.setAttribute("aria-label", "Who can stand in");
    line.append(who);
    const add = button(line, "Ask them", () => {
      if (!who.value) return;
      op("add", { key: who.value });
      add.disabled = true;
    });
    add.id = "askStandIn";
    const hint = el("small");
    root.append(line, hint);
    root.append(
      el("h4", "Before you choose someone"),
      el(
        "p",
        "A stand-in gets the server's keys and every message, also from channels that are closed to their role. Private messages are not included. Choose only people you would trust with your own PC.",
      ),
      el(
        "p",
        "If you remove someone, their copy is deleted the next time they connect. Internet invites made before that stop working after a restart, so send new ones. Someone who changed their Sugar could still keep what they had.",
      ),
    );
    let drawn = "";
    return () => {
      const now = state || {},
        key = JSON.stringify([now, users.map((u) => [u.id, u.name])]);
      if (key === drawn) return;
      drawn = key;
      const helpers = now.helpers || [];
      list.replaceChildren();
      if (!helpers.length)
        list.append(
          el(
            "p",
            now.available
              ? "Nobody yet. The server stops when you leave."
              : "This server can't be handed over. That works for servers without an encrypted history that are hosted in the Sugar app.",
          ),
        );
      helpers.forEach((h, i) => {
        const row = el("section", null, "adminRow"),
          bar = el("div", null, "adminLine"),
          info = el("div", null, "adminInfo"),
          tools = el("div", null, "adminTools");
        row.dataset.standin = h.id;
        info.append(
          el("b", i + 1 + ". " + (h.name || "Someone")),
          el("small", describe(h, now)),
        );
        if (i) button(tools, "Move to top", () => op("first", { key: h.id }));
        if (hosting() && h.online && h.copied)
          button(tools, "Hand over now", () => {
            op("give", { key: h.id });
            notice("Moving the server to " + h.name + "'s PC…");
          });
        if (h.id !== now.hosting)
          danger(button(tools, "Remove", () => op("remove", { key: h.id })));
        bar.append(info, tools);
        row.append(bar);
        list.append(row);
      });
      const taken = new Set([me, ...helpers.map((h) => h.id)]),
        free = users.filter(
          (u) => !taken.has(u.id) && now.capable?.includes(u.id),
        ),
        before = who.value;
      who.replaceChildren(...free.map((u) => new Option(u.name, u.id)));
      if (free.some((u) => u.id === before)) who.value = before;
      line.hidden = !free.length || !now.available || helpers.length >= 3;
      add.disabled = false;
      hint.textContent =
        now.available && !free.length && helpers.length < 3
          ? "People show up here while they are online with the newest Sugar."
          : "";
    };
  }
  function describe(h, now) {
    if (h.id === now.hosting) return "Hosting right now";
    if (!h.ready) return "Waiting for their answer";
    if (!h.online) return "Ready, but offline";
    return h.current
      ? "Ready · copy up to date"
      : h.copied
        ? "Ready · copying the latest changes"
        : "Copying the server…";
  }

  /* ---- Start screen ---- */
  function copies(list) {
    if (!list?.length) return;
    $("saved").append(el("h4", "You stand in for"));
    for (const c of list)
      button(
        $("saved"),
        c.title + (c.owner ? " · " + c.owner : ""),
        () => reopen(c),
        "server",
      ).dataset.copy = c.id;
  }
  async function reopen(copy) {
    if ($("start").disabled) return;
    if (!$("nickname").value.trim()) return notice("Enter your display name");
    const c = modal("Looking for " + copy.title + "…");
    const text = el("p", "Checking who is hosting it.");
    c.append(text);
    const shown = () => $("modal").open && text.isConnected;
    let target;
    try {
      target = await api.follow({ id: copy.id });
    } catch (e) {
      text.textContent = reasonOf(e);
      return;
    }
    if (!shown()) return;
    if (target?.invite) {
      $("modal").close();
      return enter(target);
    }
    text.textContent =
      "Nobody is hosting it right now. Your PC can host it until " +
      (copy.owner || "the owner") +
      " is back.";
    const go = button(c, "Host it on this PC", async () => {
      go.disabled = true;
      try {
        const own = await api.follow({ id: copy.id, explicit: true });
        if (!shown()) return api.giveUp();
        $("modal").close();
        if (own) enter(own);
      } catch (e) {
        text.textContent = reasonOf(e);
      }
    });
    go.className = "primary";
    go.id = "hostCopy";
    danger(
      button(c, "Delete my copy", () => {
        api.forgetCopy(copy.id).then(saved);
        $("modal").close();
      }),
    );
  }

  api.listen((m) => {
    if (["denied", "banned", "kicked", "replaced"].includes(m.type)) {
      back = null;
      state = null;
      return draw();
    }
    if (m.type === "welcome") {
      state = null;
      asked = "";
      return draw();
    }
    if (m.type !== "handover" || !me) return;
    if (m.op) return;
    state = m;
    draw();
    arrived();
    const ask = state.you === "asked" ? m.owner + m.id : "";
    if (ask && ask !== asked && !$("modal").open) consent();
    asked = ask;
  });
  return {
    closed,
    failed,
    exit,
    tab,
    copies,
    reopen,
    acting: () => away() && hosting(),
    active: () => state?.on === true,
  };
})();

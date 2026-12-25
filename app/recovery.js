"use strict";
// Returns to the open room after a crash. The main process remembers which
// room that was. Microphone, camera and screen sharing always stay off.
const recovery = (() => {
  // What to restore and say once the room is open again.
  let back = null,
    kept = "",
    timer;
  const textOf = (list) => list.filter(([, text]) => text);
  function unsent() {
    const box = $("message").value;
    const all = new Map(
      textOf([
        ...[...drafts].filter(([key]) => key !== channel || !box),
        [channel, box],
      ]),
    );
    // The chat window closes, so its text moves to this one.
    for (const [key, text] of popouts.unsent())
      all.set(key, (all.has(key) ? all.get(key) + "\n" : "") + text);
    return { me, channel, list: [...all] };
  }
  // The main process keeps this in memory only, in case this page crashes.
  function keep() {
    if (!me) return;
    const now = unsent(),
      text = JSON.stringify(now);
    if (text === kept) return;
    kept = text;
    api.keepDrafts(now).catch(() => {});
  }
  for (const type of ["input", "submit", "click", "keyup"])
    document.addEventListener(type, () => {
      clearTimeout(timer);
      timer = setTimeout(keep, 200);
    });
  function restore(old) {
    if (old?.me !== me) return;
    if (channels.includes(old.channel) && old.channel !== channel)
      select(old.channel);
    for (const [key, text] of old.list) {
      if (!channels.includes(key)) continue;
      if (key === channel && !$("message").disabled) $("message").value = text;
      else drafts.set(key, text);
    }
    tabs();
  }
  api.listen((m) => {
    if (m.type === "denied") back = null;
    if (m.type !== "welcome") return;
    kept = "";
    const now = back;
    back = null;
    if (!now || now.invite != lastInvite) return;
    restore(now.drafts);
    keep();
    notice(now.told);
  });
  async function rehost(id, told, old) {
    mode(false);
    back = { told, drafts: old };
    await start({ id });
    if (!host) back = null;
  }
  // The host's own connection ended. Guests reconnect by themselves.
  function closed(m) {
    if (!m.server) return false;
    const old = me ? unsent() : null;
    if (m.server === "restart") {
      leave(true);
      rehost(m.id, m.told, old);
    } else {
      leave();
      notice(
        tr("Your room stopped working several times. Host it again to retry."),
      );
    }
    return true;
  }
  function rejoin({ invite, password, told, drafts: old }) {
    mode(true);
    back = { told, drafts: old, invite };
    lastInvite = invite;
    lastPassword = password;
    retryCount = 1;
    start({ invite, password }, true);
  }
  async function ask({ id, title, invite, password, relay: withRelay }) {
    const { servers, copies } = await api.list();
    const copy = id && copies?.find((c) => c.id === id);
    const room = id && (servers.find((server) => server.id === id) || copy);
    if ((id && !room) || me || $("start").disabled || $("modal").open) return;
    const c = modal(tr("Sugar closed unexpectedly"));
    if (!id && !invite) {
      c.append(
        el("p", tr("You were in {0}. Paste its invite to join again.", title)),
      );
      button(c, tr("Not now"), () => $("modal").close());
      const paste = button(c, tr("Join a server"), () => {
        $("modal").close();
        mode(true);
        $("url").focus();
      });
      paste.className = "primary";
      return;
    }
    c.append(
      el("p", tr("Reopen {0}?", title)),
      el(
        "small",
        id
          ? copy
            ? tr("Sugar first checks whether someone else hosts it by now.")
            : tr("This hosts the room again with its saved history.")
          : tr(
              "This joins the room again. Your microphone and camera start off.",
            ),
      ),
    );
    if (withRelay && !prefs.hideIp)
      c.append(
        el(
          "small",
          tr(
            "“Require relay” was on, but Sugar forgets your relay when it closes. Others can see your IP address until you set it up again in Settings, under Network & updates.",
          ),
        ),
      );
    button(c, tr("Not now"), () => $("modal").close());
    const open = button(c, tr("Reopen"), () => {
      $("modal").close();
      if (!id) {
        mode(true);
        start({ invite, password });
      } else if (copy) handover.reopen(copy);
      else if (room.encrypted) unlockRoom(room);
      else start({ id });
    });
    open.id = "reopen";
    open.className = "primary";
  }
  async function begin() {
    const { resume, offer, gpuOff, relay: own } = await api.recovery();
    relay = own ?? null;
    if (resume) {
      $("nickname").value = resume.name;
      if (resume.id) rehost(resume.id, resume.told, resume.drafts);
      else rejoin(resume);
    } else if (offer) await ask(offer);
    if (gpuOff)
      noticeSeen(
        tr(
          "Graphics acceleration is off because the graphics driver kept failing. You can turn it on again in Settings, under Startup & data.",
        ),
      );
  }
  // Joining is only possible from here on. See "start" in client.js.
  addEventListener("load", () => begin().catch(() => {}), { once: true });
  return {
    closed,
    // Unsent text, for a move to another host.
    carry: () => (me ? unsent() : null),
    restore: (old) => {
      restore(old);
      keep();
    },
  };
})();

// Settings. The system's own entry decides, so read it each time.
function startupFields(root) {
  const model = { loginStart: false, loginHidden: false };
  let before = null;
  const switches = group(root, "pair switches");
  const login = toggle(
      switches,
      "loginStart",
      tr("Start Sugar when I sign in"),
      model,
    ),
    hidden = toggle(switches, "loginHidden", tr("Start in the tray"), model);
  const note = el(
    "small",
    tr(
      "Sugar opens in the background and does not join a room. If your desktop has no tray, it starts minimized.",
    ),
  );
  root.append(note);
  const sync = () => (hidden.disabled = !before || !login.checked);
  login.disabled = true;
  login.addEventListener("change", sync);
  sync();
  api
    .startup()
    .then(({ login: state, gpuOff }) => {
      if (!root.isConnected) return;
      if (state) {
        before = state;
        login.checked = model.loginStart = state.enabled;
        hidden.checked = model.loginHidden = state.hidden;
        login.disabled = false;
        sync();
        if (state.error)
          note.textContent = tr(
            "Sugar could not read the current startup setting.",
          );
        else if (state.locked)
          note.textContent = tr(
            "Windows blocks this. Allow Sugar in Windows Settings, under Apps and Startup, then try again.",
          );
      } else
        note.textContent = tr("This system does not support this setting.");
      if (gpuOff) graphics();
    })
    .catch(() => {
      note.textContent = tr(
        "Sugar could not read the current startup setting.",
      );
    });
  function graphics() {
    const text = el(
      "small",
      tr(
        "Graphics acceleration is off because the graphics driver kept failing. Streams and animations use more processor time without it.",
      ),
    );
    root.append(el("h4", tr("Graphics")), text);
    const on = button(root, tr("Turn on at the next start"), async () => {
      on.disabled = true;
      try {
        await api.graphicsOn();
        on.remove();
        text.textContent = tr(
          "Graphics acceleration turns on the next time Sugar starts.",
        );
      } catch {
        on.disabled = false;
        text.textContent = tr("Sugar could not save this. Try again.");
      }
    });
    on.id = "graphicsOn";
  }
  return async () => {
    const want = {
      enabled: model.loginStart,
      hidden: model.loginStart && model.loginHidden,
    };
    if (
      !before ||
      (want.enabled === before.enabled &&
        want.hidden === (before.enabled && before.hidden))
    )
      return;
    try {
      before = await api.setStartup(want);
    } catch {
      throw Error(
        api.windows
          ? tr("Windows did not save the startup setting. Try again.")
          : api.mac
            ? tr(
                "macOS did not save this. Allow SugarChat in System Settings, under General and Login Items, then try again.",
              )
            : tr(
                "Sugar could not save the startup setting. Check that you can write to the autostart folder in your home folder.",
              ),
      );
    }
  };
}

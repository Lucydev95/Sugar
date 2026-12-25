"use strict";
// The right-click menu of text channels and voice rooms.
// The host checks every request. Hiding entries here is only a convenience.
const channelMenu = (() => {
  const menu = el("div");
  menu.id = "channelMenu";
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  document.body.append(menu);
  let target = null;

  const names = (kind) => (kind === "text" ? channels : meta?.voice || []);
  const exists = ({ kind, name }) => !!me && names(kind).includes(name);
  // The list is drawn again all the time, so the button is looked up by name.
  const rowOf = ({ kind, name }) =>
    [...$(kind === "text" ? "channels" : "people").children].find(
      (b) => b.dataset.menu === name,
    );

  function close(focus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    if (focus) rowOf(target)?.focus();
    target = null;
  }
  function entries({ kind, name }) {
    const list = [];
    if (kind === "text") {
      const unread = posts.filter(
        (m) => m.channel === name && pendingPosts.has(keyOf(m)),
      );
      if (unread.length)
        list.push([
          tr("Mark as read"),
          "check",
          () => {
            for (const m of unread) pendingPosts.delete(keyOf(m));
            tabs();
          },
        ]);
      const muted = channelMuted(name);
      list.push(
        [
          muted ? tr("Unmute") : tr("Mute"),
          muted ? "bell" : "bell-off",
          () => {
            const rules = alertSettings().channels;
            (rules[name] ??= { level: "", mute: 0 }).mute = muted ? 0 : -1;
            saveAlertSettings();
          },
        ],
        [
          tr("Notification settings"),
          "sliders-horizontal",
          () => openNotifications(name),
        ],
      );
    } else if (mic && $("zone").value === name)
      list.push([tr("Leave"), "phone-off", hangup]);
    else if (serverAdmin.canJoin(name))
      list.push([tr("Join"), "volume-2", () => rowOf({ kind, name })?.click()]);
    if (manager())
      list.push([
        tr("Rename"),
        "pencil",
        () => serverAdmin.renameChannel(kind, name),
      ]);
    if (serverAdmin.canDelete())
      list.push([
        tr("Delete"),
        "trash-2",
        () => serverAdmin.deleteChannel(kind, name),
        names(kind).length < 2 &&
          (kind === "text"
            ? tr("Keep at least one channel")
            : tr("Keep at least one voice room")),
      ]);
    return list;
  }
  function open(e, kind, name) {
    e.preventDefault();
    close();
    const list = entries({ kind, name });
    if (!list.length) return;
    target = { kind, name, role: roleOf(me) };
    menu.replaceChildren();
    menu.setAttribute("aria-label", (kind === "text" ? "#" : "") + name);
    for (const [title, i, act, blocked] of list) {
      const b = button(
        menu,
        title,
        () => {
          const there = exists(target);
          close(true);
          if (there) act();
          else notice(tr("That channel no longer exists."));
        },
        i,
      );
      b.setAttribute("role", "menuitem");
      if (title === tr("Delete")) b.classList.add("danger");
      if (blocked) {
        b.disabled = true;
        b.title = blocked;
      }
    }
    menu.hidden = false;
    // Stay inside the window.
    const { width, height } = menu.getBoundingClientRect(),
      fit = (at, size, room) => Math.max(8, Math.min(at, room - size - 8));
    menu.style.left = fit(e.clientX, width, innerWidth) + "px";
    menu.style.top = fit(e.clientY, height, innerHeight) + "px";
    menu.querySelector("button:enabled")?.focus();
  }
  menu.onkeydown = (e) => {
    const items = [...menu.querySelectorAll("button:enabled")],
      at = items.indexOf(document.activeElement),
      step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) items.at((at + step) % items.length)?.focus();
    else if (e.key === "Escape") close(true);
    else if (e.key === "Tab") return close(true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  menu.oncontextmenu = (e) => e.preventDefault();
  document.addEventListener(
    "pointerdown",
    (e) => menu.contains(e.target) || close(),
    true,
  );
  for (const type of ["blur", "resize"]) addEventListener(type, () => close());
  document.addEventListener("wheel", () => close(), { passive: true });

  return {
    attach(b, kind, name) {
      b.dataset.menu = name;
      b.oncontextmenu = (e) => open(e, kind, name);
      // A Mac has no key of its own for this.
      if (api.mac)
        b.onkeydown = (e) => {
          if (!e.shiftKey || e.key !== "F10") return;
          const { left, bottom } = b.getBoundingClientRect();
          e.preventDefault();
          b.dispatchEvent(
            new MouseEvent("contextmenu", {
              bubbles: true,
              cancelable: true,
              clientX: left,
              clientY: bottom,
            }),
          );
        };
    },
    // The channel may be gone, or the role changed, while the menu is open.
    check() {
      if (target && (!exists(target) || target.role !== roleOf(me))) close();
    },
  };
})();

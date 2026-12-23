"use strict";
// Pure logic, also loaded by controller-test.js in plain node.
const controllerLogic = (() => {
  const inner = 0.2;
  function deadZone(v) {
    const size = Math.min(1, Math.abs(v));
    return size < inner ? 0 : (Math.sign(v) * (size - inner)) / (1 - inner);
  }
  // A held direction is kept until the stick is close to the center, so a
  // slightly shaky or diagonal thumb does not cause extra moves.
  function stickDirection(x, y, held = "") {
    const pull = { left: -x, right: x, up: -y, down: y };
    let best = "left";
    for (const d in pull) if (pull[d] > pull[best]) best = d;
    if (held && pull[held] > 0.35 && pull[best] - pull[held] < 0.25)
      return held;
    return pull[best] > 0.55 ? best : "";
  }
  // Returns 0 while waiting, otherwise which step of this hold just fired.
  function repeat(state, dir, now) {
    if (dir !== state.dir) {
      state.dir = dir;
      state.count = dir ? 1 : 0;
      state.next = now + 400;
      return state.count;
    }
    if (!dir || now < state.next) return 0;
    state.next = now + 110;
    return ++state.count;
  }
  // Rotates a rectangle so that every direction becomes "increasing a".
  function turn(r, dir) {
    if (dir === "right") return [r.left, r.right, r.top, r.bottom];
    if (dir === "left") return [-r.right, -r.left, r.top, r.bottom];
    if (dir === "down") return [r.top, r.bottom, r.left, r.right];
    return [-r.bottom, -r.top, r.left, r.right];
  }
  // items: [{ rect, near }]. `near` is 2 in the same list, 1 in the same panel
  // and 0 elsewhere. Close relatives win over closer strangers. Returns an
  // index, or -1 at an edge.
  function nearest(from, items, dir) {
    const vertical = dir === "up" || dir === "down",
      [a0, a1, c0, c1] = turn(from, dir);
    let found = -1,
      best = Infinity;
    items.forEach(({ rect, near }, i) => {
      const [b0, b1, d0, d1] = turn(rect, dir);
      if (b0 + b1 <= a0 + a1 + 2) return;
      const cross = Math.max(0, d0 - c1, c0 - d1),
        beam = Math.min(c1, d1) - Math.max(c0, d0) > 1,
        nested = beam && b0 < a1 && b1 > a0;
      if (!nested && b0 < a1 - Math.min(a1 - a0, b1 - b0) / 2) return;
      if (vertical && !near && cross > 160) return;
      let tier = 4;
      if (beam) tier = near > 1 ? 0 : 2;
      else if (vertical && near) tier = near > 1 ? 1 : 3;
      const score =
        tier * 1e6 +
        Math.max(0, b0 - a1) +
        2 * cross +
        Math.abs(d0 + d1 - c0 - c1) / 10;
      if (score < best) {
        best = score;
        found = i;
      }
    });
    return found;
  }
  return { deadZone, stickDirection, repeat, nearest };
})();
if (typeof module !== "undefined") module.exports = controllerLogic;

if (typeof window !== "undefined")
  (() => {
    const { deadZone, stickDirection, repeat, nearest } = controllerLogic;
    const root = document.documentElement,
      pads = new Set(),
      spots = new WeakMap();
    const names = ["a", "b", "x", "y", "lb", "rb", "lt", "", "back", "start"];
    const arrows = { 12: "up", 13: "down", 14: "left", 15: "right" };
    const replies = [
      tr("On my way"),
      tr("brb"),
      "gg",
      tr("Ready"),
      tr("One minute"),
    ];
    // Hiding the window would leave a couch user without a way back.
    const reachable =
      ":is(button, input, select, textarea, a[href], summary, video, " +
      '[tabindex]:not([tabindex="-1"])):not(:disabled, #windowControls *, [role="separator"])';
    let listening = false,
      settled = 0,
      greeted = false,
      frameId = 0,
      fresh = true,
      held = new Set(),
      blocked = new Set(),
      moving = { dir: "" },
      talkButton = "",
      noted = null,
      lastFrame = 0,
      carry = [0, 0];

    const active = () => root.classList.contains("controller");
    const leaveMode = (e) => {
      if (e.type === "pointermove" && !e.movementX && !e.movementY) return;
      setMode(false);
    };
    function setMode(on) {
      if (active() === on) return;
      root.classList.toggle("controller", on);
      for (const type of ["pointermove", "pointerdown", "wheel", "keydown"])
        if (on) window.addEventListener(type, leaveMode, true);
        else window.removeEventListener(type, leaveMode, true);
    }

    const scope = () =>
      [...document.querySelectorAll("dialog:modal")].at(-1) ||
      document.fullscreenElement ||
      document.body;
    const inDialog = (area) => area.tagName === "DIALOG";
    function visible(e) {
      const r = e.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        e.checkVisibility({ visibilityProperty: true }) &&
        (e.tagName !== "VIDEO" || !!e.onclick || e.controls)
      );
    }
    const focusables = (area) =>
      [...area.querySelectorAll(reachable)].filter(visible);
    function scroller(e) {
      for (
        let p = e.parentElement;
        p && p !== document.body;
        p = p.parentElement
      )
        if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
      return null;
    }
    // Lists are rebuilt when someone joins or posts. The key finds the control
    // that replaced the focused one, never a similar one of another message.
    const keyFor = (e) =>
      [
        e.tagName,
        e.id,
        e.closest("[data-post]")?.dataset.post,
        e.dataset.room || e.dataset.speaker || e.title || e.textContent,
      ].join("|");
    const box = (r) => ({
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
    });
    function current(area) {
      const e = document.activeElement;
      return e && e !== area && area.contains(e) && e.matches(reachable)
        ? e
        : null;
    }
    function remember(area = scope()) {
      const e = (noted = current(area));
      if (e)
        spots.set(area, {
          key: keyFor(e),
          rect: box(e.getBoundingClientRect()),
        });
    }
    function focusTo(e) {
      if (!e) return;
      // Videos open full screen on click but cannot take focus by themselves.
      if (e.tagName === "VIDEO" && !e.controls) e.tabIndex = -1;
      e.focus({ preventScroll: true });
      e.scrollIntoView({ block: "nearest", inline: "nearest" });
      remember();
    }
    function recover(area) {
      const spot = spots.get(area);
      const same = spot && focusables(area).find((e) => keyFor(e) === spot.key);
      if (same) focusTo(same);
      else if (inDialog(area)) focusTo(focusables(area)[0]);
      else return false;
      return true;
    }
    function land(area) {
      if (recover(area)) return;
      const list = focusables(area),
        home = [$("message"), $("partyText")].find((e) => list.includes(e));
      focusTo(
        (area === document.body && me && home) ||
          list.find((e) => e.matches("nav .selected")) ||
          list[0],
      );
    }

    // After the right stick scrolled the focused control out of view, moves
    // continue from the edge of the visible part.
    function origin(e, view) {
      const r = box(e.getBoundingClientRect());
      if (!view) return r;
      const v = view.getBoundingClientRect();
      const top = Math.min(Math.max(r.top, v.top - 1), v.bottom);
      const bottom = Math.max(Math.min(r.bottom, v.bottom + 1), v.top);
      return {
        ...r,
        top: Math.min(top, bottom),
        bottom: Math.max(top, bottom),
      };
    }
    function scrolledAway(e, from, views) {
      for (let p = views(e); p; p = views(p)) {
        if (p.contains(from)) return false;
        const r = e.getBoundingClientRect(),
          v = p.getBoundingClientRect();
        if (
          r.bottom <= v.top + 4 ||
          r.top >= v.bottom - 4 ||
          r.right <= v.left + 4 ||
          r.left >= v.right - 4
        )
          return true;
      }
      return false;
    }
    function move(dir) {
      const area = scope(),
        from = current(area);
      if (!from && !spots.has(area)) return land(area);
      const cache = new Map();
      const views = (e) => {
        const p = e.parentElement;
        if (!cache.has(p)) cache.set(p, scroller(e));
        return cache.get(p);
      };
      const view = from && views(from),
        panel = from?.closest("nav, main, aside, dialog") || view,
        inside = view && panel.contains(view) ? view : panel;
      const list = focusables(area).filter(
        (e) => e !== from && !scrolledAway(e, from, views),
      );
      const i = nearest(
        from ? origin(from, view) : spots.get(area).rect,
        list.map((e) => ({
          rect: e.getBoundingClientRect(),
          near: inside?.contains(e) ? 2 : panel?.contains(e) ? 1 : 0,
        })),
        dir,
      );
      if (i >= 0) focusTo(list[i]);
      else if (!from) land(area);
    }

    function changed(e) {
      for (const type of ["input", "change"])
        e.dispatchEvent(new Event(type, { bubbles: true }));
    }
    function adjust(e, way, count) {
      if (e.type === "range") {
        const min = Number(e.min || 0),
          max = Number(e.max || 100),
          step = e.step === "any" ? (max - min) / 100 : Number(e.step) || 1,
          before = e.value;
        const next = Number(before) + way * step * (count > 4 ? 5 : 1);
        e.value = Math.min(max, Math.max(min, next));
        if (e.value !== before) changed(e);
        return;
      }
      let i = e.selectedIndex + way;
      while (e.options[i]?.disabled) i += way;
      if (!e.options[i]) return;
      e.selectedIndex = i;
      changed(e);
    }
    function go(dir, count) {
      const e = current(scope());
      if (
        (dir === "left" || dir === "right") &&
        e?.matches("select, input[type=range]")
      )
        adjust(e, dir === "right" ? 1 : -1, count);
      else move(dir);
    }
    function step(way) {
      const area = scope();
      if (area !== document.body) {
        const list = focusables(area),
          i = list.indexOf(current(area));
        return focusTo(list[(i + way + list.length) % list.length]);
      }
      if (!me || channels.length < 2) return;
      const i = channels.indexOf(channel) + way;
      select(channels[(i + channels.length) % channels.length]);
    }

    function insertReply(text) {
      const t = $("message"),
        lead = /\S$/.test(t.value.slice(0, t.selectionStart)) ? " " : "";
      const size = t.value.length - (t.selectionEnd - t.selectionStart);
      if (size + lead.length + text.length > t.maxLength)
        return notice(tr("Message is too long"));
      t.setRangeText(lead + text, t.selectionStart, t.selectionEnd, "end");
      $("modal").close();
      focusTo($("compose").querySelector("button.primary"));
    }
    function quickReplies() {
      const c = modal(tr("Quick replies"));
      c.append(
        el("p", tr("Adds the text to your message. Press Send to post it.")),
      );
      const grid = group(c, "grid replies");
      for (const text of replies) button(grid, text, () => insertReply(text));
      focusTo(grid.firstChild);
    }
    function activate() {
      const area = scope(),
        e = current(area);
      if (!e) return land(area);
      if (e === $("talk")) return talk("a");
      if (e === $("message")) return quickReplies();
      if (e.matches("select, [type=range]"))
        return notice(tr("Use left and right to change this."));
      if (e.type === "color") return notice(tr("Use a mouse to pick a color."));
      if (
        e.matches("textarea, input") &&
        !["checkbox", "radio", "file", "button", "submit"].includes(e.type)
      )
        return notice(tr("Use a keyboard to type here."));
      if (e.tagName === "VIDEO" && !e.onclick) {
        if (e.paused) e.play().catch(() => {});
        else e.pause();
        return;
      }
      e.click();
    }
    function back() {
      const area = scope();
      if (inDialog(area)) return area.close();
      if (document.fullscreenElement)
        return document.exitFullscreen().catch(() => {});
      if (!me) return;
      if (replyKey) {
        clearReply();
        if (focusables(area).includes($("message")))
          return focusTo($("message"));
      }
      const side = document.querySelector("nav");
      if (!side.contains(document.activeElement))
        focusTo(side.querySelector(".selected") || focusables(side)[0]);
    }
    function toggleMic() {
      if (!me) return;
      if (mic) $("mic").click();
      else notice(tr("Join a voice room first."));
    }
    function emoji() {
      if (!me || scope() !== document.body) return;
      $("smile").click();
      focusTo($("content").querySelector(".cell, button"));
    }
    function help() {
      const c = modal(tr("Controller")),
        list = el("dl", null, "padMap"),
        swap = prefs.controllerSwap;
      for (const [key, text] of [
        [tr("D-pad or left stick"), tr("Move")],
        [tr("Left and right"), tr("Change a slider or list")],
        ["A", tr("Select. On the message box: quick replies")],
        ["B", tr("Close, cancel a reply or go to the sidebar")],
        [swap ? "Y" : "X", tr("Mute or unmute your mic")],
        [swap ? "X" : "Y", tr("Emoji")],
        ["LB and RB", tr("Previous and next channel, or item in a window")],
        ["LT", tr("Hold to talk, in push-to-talk mode")],
        [tr("Right stick"), tr("Scroll")],
        [tr("Start"), tr("Settings")],
        [tr("Select or View"), tr("This list")],
      ])
        list.append(el("dt", key), el("dd", text));
      c.append(
        list,
        el(
          "small",
          tr(
            "Sugar ignores the controller while another window is in use. Turn it off or swap A and B in Settings under Appearance.",
          ),
        ),
      );
    }

    function talk(name) {
      if (!mic || prefs.mode !== "Hold" || $("modal").open) return;
      talkButton = name;
      holding = true;
      applyVoice();
    }
    function endTalk() {
      if (!talkButton) return;
      talkButton = "";
      releaseTalk();
    }
    const actions = {
      a: activate,
      b: back,
      x: toggleMic,
      y: emoji,
      lb: () => step(-1),
      rb: () => step(1),
      lt: () => talk("lt"),
      start: () => scope().tagName !== "DIALOG" && settings(),
      back: () => scope().tagName !== "DIALOG" && help(),
    };
    function press(name) {
      const hidden = !active();
      if (name !== "lt") setMode(true);
      // The focus ring was not showing, so the first A only reveals it.
      if (name === "a" && hidden && current(scope()))
        return focusTo(current(scope()));
      actions[name]();
      remember();
    }

    function scroll(x, y, time) {
      const area = scope();
      let view = document.activeElement;
      do view = scroller(view);
      while (view && view.scrollHeight <= view.clientHeight + 1);
      if (!view || !area.contains(view))
        view = area === document.body ? $("feed") : area;
      [x, y].forEach((v, i) => {
        carry[i] = v ? carry[i] + v * Math.abs(v) * time * 1.3 : 0;
        const whole = Math.trunc(carry[i]);
        carry[i] -= whole;
        if (whole) view[i ? "scrollTop" : "scrollLeft"] += whole;
      });
    }

    function read() {
      const down = new Set();
      let dir = "",
        found = false,
        x = 0,
        y = 0,
        sx = 0,
        sy = 0;
      const larger = (a, b = 0) => (Math.abs(b) > Math.abs(a) ? b : a);
      for (const pad of navigator.getGamepads()) {
        if (!pad?.connected || pad.mapping !== "standard") continue;
        found = true;
        pad.buttons.forEach((b, i) => {
          if (!(i === 6 ? b.pressed || b.value > 0.5 : b.pressed)) return;
          if (arrows[i]) dir = dir && dir === moving.dir ? dir : arrows[i];
          let name = names[i];
          if (prefs.controllerSwap && i < 2) name = names[1 - i];
          if (name) down.add(name);
        });
        x = larger(x, pad.axes[0]);
        y = larger(y, pad.axes[1]);
        sx = larger(sx, pad.axes[2]);
        sy = larger(sy, pad.axes[3]);
      }
      if (!found) return null;
      dir ||= stickDirection(x, y, moving.dir);
      if (dir) down.add("move");
      sx = deadZone(sx);
      sy = deadZone(sy);
      if (sx || sy) down.add("scroll");
      return { down, dir, sx, sy };
    }
    const ready = () =>
      prefs.controller &&
      pads.size > 0 &&
      document.hasFocus() &&
      document.visibilityState === "visible";
    function stop() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      endTalk();
    }
    function start() {
      if (frameId || !ready()) return;
      fresh = true;
      moving = { dir: "" };
      frameId = requestAnimationFrame(frame);
    }
    function frame(now) {
      const pad = ready() && read();
      if (!pad) return stop();
      frameId = requestAnimationFrame(frame);
      const { down } = pad;
      if (!greeted) {
        greeted = true;
        notice(tr("Controller connected. Select shows the buttons."));
      }
      if (fresh || performance.now() < settled) {
        // Buttons held from a game must be let go before they count here.
        fresh = false;
        blocked = new Set(down);
        held = new Set();
        lastFrame = now;
      }
      for (const name of blocked) {
        if (down.has(name)) down.delete(name);
        else blocked.delete(name);
      }
      if (talkButton && (!holding || !down.has(talkButton))) endTalk();
      const area = scope();
      if (active()) {
        const e = current(area);
        if (!e) recover(area);
        else if (e !== noted) remember(area);
      }
      if (down.size) serverAdmin.present();
      const pressed = [...down].filter((name) => !held.has(name));
      held = down;
      for (const name of pressed) if (actions[name]) press(name);
      const count = repeat(moving, down.has("move") ? pad.dir : "", now);
      if (count) {
        setMode(true);
        go(moving.dir, count);
      }
      if (down.has("scroll")) {
        setMode(true);
        scroll(pad.sx, pad.sy, Math.min(50, now - lastFrame));
      }
      lastFrame = now;
    }

    function connected(e) {
      if (e.gamepad.mapping !== "standard") return;
      pads.add(e.gamepad.index);
      start();
    }
    function disconnected(e) {
      pads.delete(e.gamepad.index);
      if (pads.size) return;
      stop();
      setMode(false);
    }
    // Chromium checks for controllers 250 times a second while a page listens
    // for them, so listen only when a press would do something.
    function listen(on) {
      on &&= prefs.controller;
      if (on === listening) return;
      listening = on;
      const change = listening ? "addEventListener" : "removeEventListener";
      window[change]("gamepadconnected", connected);
      window[change]("gamepaddisconnected", disconnected);
      if (!on) return;
      // The first readings can still be from before the pause.
      settled = performance.now() + 100;
      for (const gamepad of navigator.getGamepads())
        if (gamepad) connected({ gamepad });
    }
    // A controller can need a moment to answer after the pause, or be gone.
    function recheck() {
      if (!listening) return;
      const now = navigator.getGamepads();
      for (const index of [...pads])
        if (!now[index]?.connected) disconnected({ gamepad: { index } });
      start();
    }
    function sync() {
      listen(document.hasFocus());
      if (prefs.controller) return;
      pads.clear();
      stop();
      setMode(false);
    }
    window.addEventListener("blur", () => {
      stop();
      listen(false);
    });
    window.addEventListener("focus", () => {
      listen(document.hasFocus());
      start();
      setTimeout(recheck, 500);
    });
    document.addEventListener("visibilitychange", () =>
      document.visibilityState === "visible" ? start() : stop(),
    );
    $("modal").addEventListener("close", sync);
    sync();
  })();

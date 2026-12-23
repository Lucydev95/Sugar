"use strict";
// Effects that are cheap to skip when motion is off or a game needs the GPU.
const calm = () =>
  document.documentElement.matches(".quiet, .saving, .focusGame");

/* Panels */
const roomLayout = (() => {
  const room = $("room"),
    root = document.documentElement,
    nav = room.querySelector("nav"),
    main = room.querySelector("main"),
    aside = room.querySelector("aside"),
    streams = $("streams"),
    feed = $("feed"),
    panels = { nav, aside };
  nav.id = "navPanel";
  aside.id = "asidePanel";
  // Sizes of 0 follow the window. `noNav` and `noAside` mean collapsed.
  const plain = {
    nav: "left",
    aside: "right",
    noNav: false,
    noAside: false,
    dock: "above",
    navW: 0,
    asideW: 0,
    streamH: 0,
    streamW: 0,
  };
  const choices = {
    nav: ["left", "right"],
    aside: ["left", "right"],
    dock: ["above", "beside"],
  };
  const least = { nav: 196, aside: 175 },
    most = 420,
    leastMain = 440,
    leastStream = 220;
  const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
  function clean(saved) {
    const next = { ...plain };
    if (!saved || typeof saved !== "object") return next;
    for (const key in plain) {
      const v = saved[key];
      if (
        choices[key] ? choices[key].includes(v) : typeof v === typeof next[key]
      )
        next[key] = v;
      if (typeof plain[key] === "number")
        next[key] =
          Number.isFinite(next[key]) && next[key] > 0
            ? Math.round(clamp(next[key], 100, 4000))
            : 0;
    }
    return next;
  }
  // Saved apart from `prefs`, because an open Settings dialog holds a copy.
  let state = clean();
  try {
    state = clean(JSON.parse(localStorage.sugarLayout || "null"));
  } catch {}
  function save() {
    try {
      localStorage.sugarLayout = JSON.stringify(state);
    } catch {}
  }

  // What fits now. The wanted sizes stay in `state` for when there is room.
  let fit = {};
  function measure() {
    const width = innerWidth,
      gaming = root.classList.contains("focusGame"),
      small = width <= 1020,
      navOn = !state.noNav,
      asideOn = !state.noAside && !gaming;
    let n = navOn
        ? clamp(
            state.navW || (gaming ? 196 : small ? 205 : 235),
            least.nav,
            most,
          )
        : 0,
      a = asideOn
        ? clamp(state.asideW || (small ? 175 : 218), least.aside, most)
        : 0,
      over = Math.max(0, n + a - (width - leastMain));
    if (asideOn) {
      const cut = Math.min(over, a - least.aside);
      a -= cut;
      over -= cut;
    }
    if (navOn) n -= Math.min(over, n - least.nav);
    const order = ["main"];
    // Channels stay on the outside when both panels share a side.
    if (asideOn)
      state.aside === "left" ? order.unshift("aside") : order.push("aside");
    if (navOn) state.nav === "left" ? order.unshift("nav") : order.push("nav");
    const middle = width - n - a,
      // A party has its own second column next to its chat.
      chat = main.classList.contains("partyOpen") ? 460 : 300,
      room = middle - chat,
      beside = state.dock === "beside" && room >= leastStream;
    return {
      width,
      gaming,
      nav: n,
      aside: a,
      main: middle,
      order,
      beside,
      sideMax: room,
      side: clamp(state.streamW || Math.round(middle / 2), leastStream, room),
    };
  }
  function arrange() {
    if (room.hidden) return;
    fit = measure();
    const { order } = fit;
    room.style.gridTemplateAreas = '"' + order.join(" ") + '"';
    room.style.gridTemplateColumns = order
      .map((name) => (name === "main" ? "minmax(0, 1fr)" : fit[name] + "px"))
      .join(" ");
    room.dataset.corner = order.at(-1);
    let x = 0;
    for (const name of order) {
      if (name === "main") {
        x += fit.main;
        continue;
      }
      const { bar } = dividers[name],
        onLeft = state[name] === "left";
      panels[name].dataset.side = state[name];
      bar.style.left = (onLeft ? x + fit[name] : x) + "px";
      x += fit[name];
    }
    for (const name in panels) {
      const shown = order.includes(name);
      panels[name].hidden = !shown;
      dividers[name].bar.hidden = !shown;
    }
    main.classList.toggle("beside", fit.beside && !streams.hidden);
    main.classList.toggle("sized", !fit.beside && !!state.streamH);
    main.style.setProperty("--side", fit.side + "px");
    main.style.setProperty("--tall", state.streamH + "px");
    drawControls();
    for (const name in dividers) dividers[name].describe();
    dispatchEvent(new Event("sugar:layout"));
  }

  /* Dividers */
  function divider(id, title, target, model) {
    const bar = el("div", null, "divider");
    bar.id = id;
    bar.tabIndex = 0;
    bar.setAttribute("role", "separator");
    bar.setAttribute("aria-label", title);
    bar.setAttribute("aria-controls", target);
    bar.title = tr("Drag to resize. Double-click to reset.");
    let from = null;
    // Where the size grows: right or down is 1, left is -1.
    const place = (e) => (model.across() ? e.clientX : e.clientY);
    const set = (n) => {
      const [low, high] = model.range();
      state[model.key()] = Math.round(clamp(n, low, Math.max(low, high)));
      arrange();
    };
    function end(keep) {
      if (!from) return;
      const { key, wanted, moved } = from;
      from = null;
      bar.classList.remove("held");
      if (!moved) return;
      if (!keep) state[key] = wanted;
      arrange();
      if (keep) save();
    }
    bar.onpointerdown = (e) => {
      if (e.button || from) return;
      bar.setPointerCapture(e.pointerId);
      bar.classList.add("held");
      const key = model.key();
      from = { at: place(e), size: model.size(), key, wanted: state[key] };
    };
    bar.onpointermove = (e) => {
      if (!from) return;
      const by = place(e) - from.at;
      // A click must not replace the wanted size with the one that fits now.
      if (!from.moved && Math.abs(by) < 3) return;
      from.moved = true;
      set(from.size + by * model.grows());
    };
    bar.onpointerup = () => end(true);
    bar.onlostpointercapture = bar.onpointercancel = () => end(false);
    bar.ondblclick = () => {
      state[model.key()] = 0;
      arrange();
      save();
    };
    bar.onkeydown = (e) => {
      if (e.key === "Escape" && from) return end(false);
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const [low, high] = model.range();
      const way = (
        model.across()
          ? { ArrowLeft: -1, ArrowRight: 1 }
          : { ArrowUp: -1, ArrowDown: 1 }
      )[e.key];
      if (way) set(model.size() + way * model.grows() * 16);
      else if (e.key === "Home") set(low);
      else if (e.key === "End") set(high);
      else if (e.key === "Enter" && model.fold) model.fold();
      else return;
      e.preventDefault();
      save();
    };
    function describe() {
      if (bar.hidden || (bar === streamBar?.bar && streams.hidden)) return;
      const [low, high] = model.range(),
        now = Math.round(model.size());
      bar.setAttribute(
        "aria-orientation",
        model.across() ? "vertical" : "horizontal",
      );
      bar.setAttribute("aria-valuemin", Math.round(Math.min(low, now)));
      bar.setAttribute("aria-valuemax", Math.round(Math.max(high, now)));
      bar.setAttribute("aria-valuenow", now);
      bar.setAttribute("aria-valuetext", tr("{0} pixels", now));
    }
    return { bar, describe };
  }
  const panelBar = (name, title) =>
    divider(name + "Divider", title, panels[name].id, {
      across: () => true,
      key: () => name + "W",
      size: () => fit[name],
      grows: () => (state[name] === "left" ? 1 : -1),
      range: () => [
        least[name],
        Math.min(
          most,
          fit.width - leastMain - fit[name === "nav" ? "aside" : "nav"],
        ),
      ],
      fold: () => {
        fold(name);
        toggles[name].focus();
      },
    });
  let streamBar;
  const dividers = {
    nav: panelBar("nav", tr("Resize channels")),
    aside: panelBar("aside", tr("Resize members")),
  };
  streamBar = dividers.streams = divider(
    "streamsDivider",
    tr("Resize streams"),
    "streams",
    {
      across: () => fit.beside,
      key: () => (fit.beside ? "streamW" : "streamH"),
      size: () => (fit.beside ? fit.side : streams.offsetHeight),
      grows: () => (fit.beside ? -1 : 1),
      range: () => {
        if (fit.beside) return [leastStream, fit.sideMax];
        const party = main.classList.contains("partyOpen"),
          below = party ? $("partyView") : feed;
        return [
          120,
          streams.offsetHeight + below.offsetHeight - (party ? 260 : 150),
        ];
      },
    },
  );
  room.append(dividers.nav.bar, dividers.aside.bar);
  streams.after(streamBar.bar);

  /* Moving a panel to the other side */
  const other = (side) => (side === "left" ? "right" : "left"),
    names = { nav: tr("channels"), aside: tr("members") };
  // Moves things from where they were with a transform, so nothing reflows.
  function glide(change) {
    const parts = calm() ? [] : [nav, main, aside],
      old = parts.map((p) => p.getBoundingClientRect());
    change();
    parts.forEach((p, i) => {
      const now = p.getBoundingClientRect();
      if (!now.width) return;
      const by = old[i].width ? old[i].left - now.left : 0;
      if (by || !old[i].width)
        p.animate(
          old[i].width
            ? { transform: ["translateX(" + by + "px)", "none"] }
            : { opacity: [0, 1] },
          { duration: 170, easing: "cubic-bezier(.2,.8,.3,1)" },
        );
    });
  }
  function moveTo(name, side) {
    if (state[name] === side) return;
    glide(() => {
      state[name] = side;
      arrange();
    });
    save();
  }
  const zone = el("div");
  zone.id = "dropSide";
  zone.hidden = true;
  room.append(zone);
  function grip(name) {
    const b = button(panels[name].querySelector("header"), "", (e) => {
      // Keyboard and controller clicks have no mouse detail.
      if (!e.detail) moveTo(name, other(state[name]));
    });
    icon(b, "grip-vertical");
    b.id = name + "Grip";
    b.className = "panelGrip";
    let from = null;
    function end(drop) {
      if (!from) return;
      const { side, moved } = from;
      from = null;
      zone.hidden = true;
      window.removeEventListener("keydown", cancel, true);
      if (moved && drop && side !== state[name])
        glide(() => {
          lift(null);
          state[name] = side;
          arrange();
          save();
        });
      else lift(null);
    }
    function lift(x) {
      panels[name].classList.toggle("lifted", x != null);
      panels[name].style.transform = x == null ? "" : "translateX(" + x + "px)";
    }
    function cancel(e) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      end(false);
    }
    b.onpointerdown = (e) => {
      if (e.button || from) return;
      b.setPointerCapture(e.pointerId);
      from = { x: e.clientX, side: state[name] };
      window.addEventListener("keydown", cancel, true);
    };
    b.onpointermove = (e) => {
      if (!from) return;
      const by = e.clientX - from.x;
      if (!from.moved && Math.abs(by) < 6) return;
      from.moved = true;
      from.side = e.clientX < innerWidth / 2 ? "left" : "right";
      lift(by);
      zone.hidden = from.side === state[name];
      zone.className = from.side;
      zone.style.width = fit[name] + "px";
    };
    b.onpointerup = () => end(true);
    b.onlostpointercapture = b.onpointercancel = () => end(false);
    b.onkeydown = (e) => {
      const side = { ArrowLeft: "left", ArrowRight: "right" }[e.key];
      if (!side) return;
      e.preventDefault();
      moveTo(name, side);
    };
    return b;
  }
  const grips = { nav: grip("nav"), aside: grip("aside") };

  /* Buttons in the chat header */
  const head = main.querySelector("header");
  function fold(name) {
    glide(() => {
      const key = name === "nav" ? "noNav" : "noAside";
      state[key] = !state[key];
      arrange();
    });
    save();
  }
  function toggle(name) {
    const b = button(head, "", () => fold(name), "x");
    b.id = name + "Toggle";
    b.className = "panelToggle";
    b.setAttribute("aria-controls", panels[name].id);
    return b;
  }
  const toggles = { nav: toggle("nav"), aside: toggle("aside") };
  const dock = button(
    head,
    "",
    () => {
      state.dock = state.dock === "above" ? "beside" : "above";
      arrange();
      save();
      if (state.dock === "beside" && !fit.beside)
        notice(
          tr(
            "There is no room beside the chat yet. Make the window wider or hide a panel.",
          ),
        );
    },
    "x",
  );
  dock.id = "dockStreams";
  dock.className = "panelToggle";
  function put(node, values) {
    for (const key in values)
      if (node.getAttribute(key) !== values[key])
        node.setAttribute(key, values[key]);
  }
  // Each button sits at the end of the header where its panel is.
  let placed = "";
  function placeToggles() {
    if (placed === state.nav + state.aside) return;
    placed = state.nav + state.aside;
    const on = (side) => (name) => state[name] === side,
      focused = document.activeElement;
    head.prepend(...["nav", "aside"].filter(on("left")).map((n) => toggles[n]));
    head.append(
      dock,
      ...["aside", "nav"].filter(on("right")).map((n) => toggles[n]),
    );
    if (head.contains(focused)) focused.focus();
  }
  function drawControls() {
    placeToggles();
    for (const name in toggles) {
      const b = toggles[name],
        shown = fit.order.includes(name),
        text = shown
          ? tr("Hide {0}", names[name])
          : tr("Show {0}", names[name]);
      b.hidden = name === "aside" && fit.gaming;
      put(b, {
        title: text,
        "aria-label": text,
        "aria-expanded": String(shown),
      });
      put(b.firstChild, {
        src:
          "icons/" +
          (name === "aside" ? "users" : "panel-" + state.nav) +
          ".svg",
      });
      const move =
        other(state[name]) === "left"
          ? tr("Move {0} to the left side", names[name])
          : tr("Move {0} to the right side", names[name]);
      put(grips[name], {
        title: tr("{0}. Drag or press Enter.", move),
        "aria-label": move,
      });
    }
    const text =
      state.dock === "above"
        ? tr("Put streams beside the chat")
        : tr("Put streams above the chat");
    dock.hidden = streams.hidden;
    put(dock, { title: text, "aria-label": text });
    put(dock.firstChild, {
      src:
        "icons/" + (state.dock === "above" ? "columns-2" : "rows-2") + ".svg",
    });
  }

  /* Keep the newest message in view while the chat changes size. */
  let following = true,
    seen = "",
    last = 0;
  const atEnd = () =>
    feed.scrollHeight - feed.scrollTop - feed.clientHeight < 45;
  const feedSize = () => feed.clientWidth + "x" + feed.clientHeight;
  feed.addEventListener(
    "scroll",
    () => {
      // Right after a size change this would misread where the reader was.
      if (feedSize() !== seen) return;
      following = atEnd();
      last = feed.scrollTop;
    },
    { passive: true },
  );
  new ResizeObserver(() => {
    if (!feed.clientHeight) return;
    seen = feedSize();
    // Someone who scrolled up at the same moment stays where they went.
    if (feed.scrollTop < last && !atEnd()) following = false;
    if (following) bottom();
    last = feed.scrollTop;
  }).observe(feed);

  addEventListener("resize", arrange);
  for (const node of [room, streams])
    new MutationObserver(arrange).observe(node, {
      attributeFilter: ["hidden"],
    });
  for (const node of [root, main])
    new MutationObserver(arrange).observe(node, { attributeFilter: ["class"] });
  new ResizeObserver(() => streamBar.describe()).observe(streams);
  arrange();

  function reset(next = plain) {
    const old = state;
    glide(() => {
      state = clean(next);
      arrange();
    });
    save();
    return old;
  }
  const changed = () => JSON.stringify(state) !== JSON.stringify(plain);
  return { reset, changed };
})();

function layoutFields(c) {
  c.append(
    el("h4", tr("Panels")),
    el(
      "small",
      tr(
        "Drag the line beside a panel to resize it, or the dots at its top to move it to the other side. Buttons above the chat hide and show panels.",
      ),
    ),
  );
  let undo = null;
  const b = button(group(c, "panelReset"), tr("Reset layout"), () => {
    if (undo) {
      roomLayout.reset(undo);
      undo = null;
    } else undo = roomLayout.reset();
    b.lastChild.textContent = undo ? tr("Undo reset") : tr("Reset layout");
  });
  b.id = "resetLayout";
  b.disabled = !roomLayout.changed();
}

/* Channel transitions */
const channelMotion = (() => {
  let running = [];
  const selected = () => $("channels").querySelector(".selected");
  // Called before the list and messages are rebuilt.
  function from() {
    // A slide still running would shift what the next jump measures.
    for (const a of running) a.cancel();
    running = [];
    return {
      key: channel,
      at: channels.indexOf(channel),
      top: selected()?.offsetTop,
    };
  }
  // Called last, after scrolling: only transforms and opacity change here.
  function play(old) {
    if (old.key === channel || calm()) return;
    const way = channels.indexOf(channel) >= old.at ? 1 : -1,
      ease = { duration: 150, easing: "cubic-bezier(.2,.75,.3,1)" };
    for (const node of [$("intro"), $("posts")])
      running.push(
        node.animate(
          {
            opacity: [0, 1],
            transform: ["translateY(" + way * 12 + "px)", "none"],
          },
          ease,
        ),
      );
    const now = selected();
    if (now && now.offsetParent && old.top != null)
      running.push(
        now.animate(
          {
            transform: [
              "translateY(" + (old.top - now.offsetTop) + "px)",
              "none",
            ],
          },
          { ...ease, pseudoElement: "::before" },
        ),
      );
  }
  return { from, play };
})();

/* Voice rings and muted marks */
const voiceRings = (() => {
  const loud = new Map();
  // -42 dB is where speech is first noticed and -8 dB is a loud voice.
  function hear(id, level) {
    const now = level
        ? Math.min(1, Math.max(0, (20 * Math.log10(level) + 42) / 34))
        : 0,
      next = Math.max(now, (loud.get(id) || 0) * 0.65);
    if (next > 0.02) loud.set(id, next);
    else loud.delete(id);
  }
  function mark(node) {
    const id = node.dataset.speaker,
      on = talkingUntil.has(id);
    if (node.classList.contains("speaking") !== on)
      node.classList.toggle("speaking", on);
    // Steps keep a steady voice from restyling the page every tick.
    const size = on ? String(Math.round((loud.get(id) || 0) * 8) / 8) : "";
    if (node.dataset.loud === size || (!on && !node.dataset.loud)) return;
    node.dataset.loud = size;
    if (on) node.style.setProperty("--loud", size);
    else node.style.removeProperty("--loud");
  }
  // Streams can be in windows of their own.
  const rows = () => everywhere("[data-speaker]");
  function show() {
    rows().forEach(mark);
  }
  function stateOf(id) {
    if (id === me) return mic ? (deaf ? "Deafened" : muted ? "Muted" : "") : "";
    const p = peers.get(id);
    if (!p || !users.find((u) => u.id === id)?.voice) return "";
    return p.deafened ? "Deafened" : p.micOff ? "Muted" : "";
  }
  // Rows are rebuilt often, so this runs after every rebuild too.
  function refresh() {
    $("me").dataset.speaker = me || "";
    for (const node of rows()) {
      const state = stateOf(node.dataset.speaker);
      node.classList.toggle("micOff", state === "Muted");
      node.classList.toggle("deafOff", state === "Deafened");
      if (state) node.setAttribute("aria-description", tr.said(state));
      else node.removeAttribute("aria-description");
      if (node.matches(".roomMember")) node.title = tr.said(state);
      mark(node);
    }
  }
  // Friends see that you are muted. It only changes an icon, so an older or
  // dishonest app can do no harm with it.
  let told = "";
  const message = () => ({
    type: "voicestate",
    muted: !!mic && muted,
    deaf: !!mic && deaf,
  });
  function tell(p) {
    p.control(message());
  }
  function changed() {
    const text = JSON.stringify(message());
    if (text === told) return;
    told = text;
    for (const p of peers.values()) tell(p);
    refresh();
  }
  function receive(p, m) {
    p.micOff = m.muted === true;
    p.deafened = m.deaf === true;
    refresh();
  }
  return { hear, show, refresh, tell, changed, receive };
})();

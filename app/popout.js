"use strict";
// Streams and chat in windows of their own. Those windows are blank pages that
// this page fills and drives, so they share its video, peers and messages.
const popouts = (() => {
  const root = document.documentElement,
    open = new Map();
  let count = 0,
    chat = null;

  /* ---- Look ---- */
  // Themes live in the class, attributes and custom properties of the page.
  function dress(doc) {
    const to = doc.documentElement;
    for (const { name } of [...to.attributes])
      if (!root.hasAttribute(name)) to.removeAttribute(name);
    for (const { name, value } of root.attributes)
      if (to.getAttribute(name) !== value) to.setAttribute(name, value);
    // Animations here go on while the main window is in the tray.
    to.classList.remove("tucked");
    doc
      .getElementById("streams")
      ?.classList.toggle("noStats", $("streams").classList.contains("noStats"));
  }
  // The chat window gets the wallpaper of the room.
  function paper(doc) {
    const copy = doc.importNode($("wallpaper"), true),
      old = doc.getElementById("wallpaper");
    if (old) old.replaceWith(copy);
    else doc.body.prepend(copy);
  }
  const looks = new MutationObserver((changes) => {
    const drawn = changes.some((c) => $("wallpaper").contains(c.target));
    for (const { doc, name } of open.values()) {
      dress(doc);
      if (drawn && name === "sugar-chat") paper(doc);
    }
  });

  /* ---- Windows ---- */
  const send = (name, action) => api.popout(name, action);
  const make = (tag, id, cls) => {
    const e = el(tag, null, cls);
    if (id) e.id = id;
    return e;
  };
  function named(b, title) {
    b.title = title;
    b.setAttribute("aria-label", title);
    return b;
  }
  function control(parent, id, title, action) {
    const b = named(button(parent, "", action), title);
    b.id = id;
    return b;
  }
  // `closed` runs while the page still exists, so nodes can be taken back.
  function create(name, title, closed) {
    const child = window.open(
      "about:blank",
      name,
      root.classList.contains("controller") ? "inactive" : "",
    );
    if (!child) {
      notice(tr("Could not open another window. Close one and try again."));
      return null;
    }
    // Without a doctype the page would use old layout rules.
    child.document.open();
    child.document.write("<!doctype html><html><head></head><body></body>");
    child.document.close();
    const doc = child.document,
      page = { name, child, doc, title, visible: true };
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      const copy = doc.createElement("link");
      copy.rel = "stylesheet";
      copy.href = link.href;
      doc.head.append(copy);
    }
    doc.title = title + " · -Sugar-";
    doc.body.className = "popout";
    dress(doc);
    if (name === "sugar-chat") paper(doc);

    const room = make("div", "room"),
      bar = make("header", null, "popBar"),
      tools = make("div", null, "popTools"),
      controls = make("div", "windowControls"),
      toast = make("div", "toast");
    page.room = room;
    page.bar = bar;
    page.tools = tools;
    page.pin = named(
      button(tools, "", () => send(name, "top"), "pin"),
      tr("Keep on top"),
    );
    page.pin.className = "popPin";
    page.pin.hidden = true;
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", tr("Window controls"));
    control(controls, "minWindow", tr("Minimize"), () =>
      send(name, "minimize"),
    );
    page.max = control(controls, "maxWindow", tr("Maximize"), () =>
      send(name, "maximize"),
    );
    control(controls, "hideWindow", tr("Close"), () => send(name, "close"));
    toast.popover = "manual";
    toast.hidden = true;
    let hide;
    page.notice = (text) => {
      toast.hidden = false;
      toast.textContent = text;
      if (toast.matches(":popover-open")) toast.hidePopover();
      toast.showPopover();
      clearTimeout(hide);
      hide = setTimeout(() => {
        toast.hidden = true;
        if (toast.matches(":popover-open")) toast.hidePopover();
      }, 4500);
    };
    bar.append(tools);
    room.append(bar);
    doc.body.append(room, controls, toast);

    page.end = () => {
      if (open.get(name) !== page) return;
      open.delete(name);
      pages.delete(doc);
      leavePage(doc);
      clearTimeout(hide);
      if (!open.size) looks.disconnect();
      closed();
    };
    child.addEventListener("pagehide", page.end);
    for (const type of ["dragover", "drop"])
      child.addEventListener(type, (e) => e.preventDefault());
    child.addEventListener("keydown", (e) => {
      // On a Mac the menu has these keys.
      if (!api.mac && e.ctrlKey && !e.altKey && !e.shiftKey) {
        if (e.code === "KeyQ") api.windowAction("quit");
        else if (e.code === "KeyW") send(name, "close");
        else return;
        e.preventDefault();
      }
    });
    // Being active here counts as being active in Sugar.
    for (const type of ["pointerdown", "pointermove", "keydown", "wheel"])
      child.addEventListener(
        type,
        (e) => e.isTrusted && serverAdmin.present(),
        {
          capture: true,
          passive: true,
        },
      );
    // Push to talk works from these windows too.
    for (const type of ["keydown", "keyup"])
      child.addEventListener(type, (e) => {
        if (
          e.code !== prefs.key ||
          (type === "keydown" && e.target.matches("input,textarea,select"))
        )
          return;
        document.body.dispatchEvent(
          new KeyboardEvent(type, {
            code: e.code,
            key: e.key,
            repeat: e.repeat,
            ctrlKey: e.ctrlKey,
            altKey: e.altKey,
            metaKey: e.metaKey,
            bubbles: true,
          }),
        );
      });
    child.addEventListener("blur", () => {
      if (!globalHold) releaseTalk();
    });
    if (!open.size) {
      looks.observe(root, { attributes: true });
      looks.observe($("streams"), { attributeFilter: ["class"] });
      looks.observe($("wallpaper"), { attributes: true, subtree: true });
    }
    open.set(name, page);
    pages.add(doc);
    watchPage(doc);
    send(name, "state");
    return page;
  }
  api.onPopout((name, state) => {
    const page = open.get(name);
    if (!page) return;
    // Normally the page has already said goodbye by itself.
    if (!state) return page.end();
    named(page.max, state.maximized ? tr("Restore") : tr("Maximize"));
    page.max.classList.toggle("restoring", state.maximized);
    page.pin.hidden = !state.canTop;
    page.pin.setAttribute("aria-pressed", String(state.top));
    named(page.pin, state.top ? tr("Stop keeping on top") : tr("Keep on top"));
    page.visible = state.visible;
    pageShown(page.doc, state.visible);
    page.shown?.();
  });

  /* ---- Streams ---- */
  function tile(fig, peer) {
    const b = button(fig, "", () => popStream(fig, peer), "external-link");
    b.className = "tilePop";
    named(b, tr("Open in its own window"));
  }
  function popStream(fig, peer) {
    const v = fig.querySelector("video"),
      who = peer.user.name,
      name = "sugar-stream-" + ++count,
      gap = document.createComment(""),
      onclick = v.onclick;
    const row = make("section", null, "popRow");
    const gone = new MutationObserver(() => {
      // The stream ended or is no longer watched.
      if (!fig.isConnected) page.child.close();
    });
    const page = create(name, tr("{0}’s stream", who), () => {
      gone.disconnect();
      row.remove();
      if (holder.contains(fig)) {
        v.onclick = onclick;
        v.ondblclick = null;
        if (gap.isConnected) gap.replaceWith(fig);
        else $("streams").append(fig);
        v.play().catch(() => {});
      }
      gap.remove();
      $("streams").hidden = !$("streams").childElementCount;
      streamPanel();
    });
    if (!page) return;
    const holder = make("div", "streams"),
      title = el("b", who);
    page.bar.prepend(title);
    const game = peer.preview?.game;
    if (game) title.after(el("small", game));
    const full = () =>
      page.doc.fullscreenElement
        ? page.doc.exitFullscreen()
        : fig
            .requestFullscreen()
            .catch(() => page.notice(tr("Full screen is unavailable.")));
    named(button(page.tools, "", full, "maximize"), tr("Full screen"));
    page.room.append(holder);

    if (document.pictureInPictureElement === v)
      document.exitPictureInPicture().catch(() => {});
    if (fig.classList.contains("large")) setLarge(null);
    v.onclick = null;
    v.ondblclick = full;
    fig.replaceWith(gap);
    holder.append(fig);
    v.play().catch(() => {});
    dress(page.doc);
    gone.observe(holder, { childList: true });
    $("streams").hidden = !$("streams").childElementCount;

    row.append(el("span", tr("{0}’s stream is in its own window", who)));
    button(row, tr("Show window"), () => send(name, "show"));
    button(row, tr("Bring back"), () => send(name, "close"));
    $("live").append(row);
    streamPanel();
  }

  /* ---- Chat ---- */
  function popChat() {
    if (chat) return send(chat.name, "show");
    if (!me) return;
    const page = create("sugar-chat", tr("Chat"), () => {
      const mine = chat;
      chat = null;
      $("popChat").setAttribute("aria-pressed", "false");
      if (me) mine.handBack();
    });
    if (!page) return;
    chat = chatWindow(page);
    $("popChat").setAttribute("aria-pressed", "true");
    chat.open(channel);
    chat.box.focus();
  }
  function chatWindow(page) {
    const { doc, child } = page,
      unsent = new Map();
    let key,
      reply = null,
      end = true,
      queued = false,
      missed = false;
    const pick = make("select", "popChannel"),
      hash = el("i"),
      main = make("main"),
      feed = make("div", "feed"),
      list = make("div", "posts"),
      empty = el("p", tr("No messages here yet."), "popEmpty"),
      latest = button(main, "", () => bottom()),
      replying = make("div", "replying"),
      form = make("form", "compose"),
      box = make("textarea", "message"),
      dialog = make("dialog", "modal"),
      heading = make("b", "heading"),
      content = make("div", "content"),
      top = el("header");
    icon(hash, "hash");
    pick.setAttribute("aria-label", tr("Channel"));
    pick.onchange = () => openChannel(pick.value);
    page.bar.prepend(hash, pick);
    latest.id = "popLatest";
    latest.hidden = replying.hidden = true;
    feed.append(empty, list);
    const art = named(
      button(form, "GIF", () => artPicker(view)),
      tr("GIFs, stickers and custom emoji"),
    );
    art.id = "library";
    box.rows = 1;
    box.maxLength = 4000;
    form.append(box);
    named(
      button(form, "", () => emojiPicker(view), "smile"),
      tr("Emoji"),
    );
    const go = named(button(form, "", null, "send"), tr("Send"));
    go.type = "submit";
    go.className = "primary";
    main.prepend(feed);
    main.append(replying, form);
    page.room.append(main);
    top.append(heading, el("div", null, "grow"));
    named(
      button(top, "", () => dialog.close(), "x"),
      tr("Close"),
    ).id = "close";
    dialog.append(top, content);
    doc.body.append(dialog);
    keepControls(doc.getElementById("windowControls"), dialog);

    const view = {
      box,
      dialog,
      modal(text) {
        dialog.className = "";
        heading.textContent = text;
        content.replaceChildren();
        if (!dialog.open) dialog.showModal();
        return content;
      },
      close: () => dialog.close(),
      jump(id) {
        const target = rowOf(id);
        if (!target)
          return page.notice(
            tr("Original message is outside the loaded history"),
          );
        target.scrollIntoView({ block: "center" });
        target.animate(
          [
            {
              background: "color-mix(in srgb, var(--accent) 38%, transparent)",
            },
            { background: "transparent" },
          ],
          1000,
        );
      },
      reply(m) {
        reply = keyOf(m);
        replying.hidden = false;
        replying.replaceChildren(replyLine(m));
        named(button(replying, "", clear, "x"), tr("Cancel reply"));
        box.focus();
      },
      // Profiles open in the main window, which may be hidden.
      person() {},
    };
    const rowOf = (id) => [...list.children].find((a) => a.dataset.post === id);
    watchReactions(list, feed);
    const people = mentionBox(box, () => key);
    dialog.addEventListener("close", endSuggest);
    function clear() {
      reply = null;
      replying.hidden = true;
    }
    function bottom() {
      feed.scrollTop = feed.scrollHeight;
      moved();
    }

    // Only what has really been on screen counts as read.
    function read() {
      if (!me || !page.visible || doc.visibilityState !== "visible") return;
      const area = feed.getBoundingClientRect();
      let some = false;
      for (const a of list.children) {
        if (!pendingPosts.has(a.dataset.post)) continue;
        const r = a.getBoundingClientRect();
        if (r.bottom <= area.top || r.top >= area.bottom) continue;
        if (r.bottom > area.bottom + 4 && r.top > area.top) continue;
        some = pendingPosts.delete(a.dataset.post);
      }
      if (some) tabs();
    }
    function moved() {
      queued = false;
      const left = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
      end = left < 45;
      if (end) missed = false;
      latest.hidden = left < 160 && !missed;
      const text = missed ? tr("New messages") : tr("Latest messages");
      if (latest.textContent !== text) latest.textContent = text;
      read();
    }
    feed.addEventListener(
      "scroll",
      () => {
        if (queued) return;
        queued = true;
        child.requestAnimationFrame(moved);
      },
      { passive: true },
    );
    const settle = () => (end ? bottom() : moved());
    child.addEventListener("resize", settle);
    child.addEventListener("focus", read);
    doc.addEventListener("visibilitychange", read);
    // Pictures get their height when they arrive, styles with the first load.
    child.addEventListener("load", settle, true);
    page.shown = () => read();

    function fill() {
      list.replaceChildren(
        ...posts.filter((m) => m.channel === key).map((m) => postRow(m, view)),
      );
      empty.hidden = !!list.childElementCount;
      settleArt();
    }
    function render() {
      const at = feed.scrollTop,
        stay = !end,
        back = focusedPart(list);
      fill();
      back?.();
      if (reply && (!seen.has(reply) || meta.changes[reply]?.deleted)) clear();
      if (stay) feed.scrollTop = at;
      else feed.scrollTop = feed.scrollHeight;
      moved();
    }
    function openChannel(next) {
      if (box.value) unsent.set(key, box.value);
      else unsent.delete(key);
      key = next;
      box.value = unsent.get(key) || "";
      unsent.delete(key);
      clear();
      end = true;
      missed = false;
      const first = posts.find(
        (m) => m.channel === key && pendingPosts.has(keyOf(m)),
      );
      // Start reading where the unread messages begin.
      const start = first && keyOf(first);
      fill();
      if (start) rowOf(start).scrollIntoView({ block: "start" });
      else feed.scrollTop = feed.scrollHeight;
      moved();
      sync();
      box.focus();
    }
    function sync() {
      if (!me) return;
      if (key ? !channels.includes(key) : channels.length) {
        const lost = key;
        openChannel(serverAdmin.firstChannel());
        if (lost) page.notice(tr("#{0} is no longer open to you.", lost));
        return;
      }
      const waiting = new Map();
      for (const m of posts)
        if (pendingPosts.has(keyOf(m)))
          waiting.set(m.channel, (waiting.get(m.channel) || 0) + 1);
      const names = channels.map((name) =>
        waiting.has(name)
          ? tr("{0}  ({1} new)", name, waiting.get(name))
          : name,
      );
      // Rebuilding would close the list while someone is choosing.
      channels.forEach((name, i) => {
        let o = pick.options[i];
        if (!o) pick.append((o = el("option")));
        if (o.value !== name) o.value = name;
        if (o.textContent !== names[i]) o.textContent = names[i];
      });
      while (pick.options.length > channels.length)
        pick.lastElementChild.remove();
      pick.value = key || "";
      pick.disabled = !channels.length;
      const text = (key ? "#" + key : tr("Chat")) + " · -Sugar-";
      if (doc.title !== text) doc.title = text;
      composer();
    }
    function composer() {
      const can = !!me && serverAdmin.canPost(key);
      // Without a server nothing in the old messages works.
      list.inert = !me;
      if (!can) {
        clear();
        people.close();
      }
      box.disabled = !can;
      for (const b of form.querySelectorAll("button")) b.disabled = !can;
      box.placeholder = can
        ? tr("Message #{0}", key)
        : !me
          ? tr("Reconnecting…")
          : key
            ? tr("You can read here, but not post")
            : tr("No channel is open to you");
    }
    // Kept with the drafts of the main window, in case Sugar crashes.
    const keep = () => document.dispatchEvent(new Event("input"));
    box.addEventListener("input", keep);
    form.addEventListener("submit", keep);
    form.onsubmit = (e) => {
      e.preventDefault();
      const text = box.value.trim();
      if (!text || !me || !serverAdmin.canPost(key)) return;
      sendPost(key, text, reply);
      clear();
      box.value = "";
      box.focus();
    };
    box.onkeydown = (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit();
      }
    };
    return {
      reading: (name) =>
        name === key && end && page.visible && !dialog.open && doc.hasFocus(),
      name: page.name,
      child,
      box,
      open: openChannel,
      render,
      sync,
      add(m) {
        if (m.channel !== key) return;
        // Old messages leave the history as new ones arrive.
        while (
          list.firstElementChild &&
          !posts.some((p) => keyOf(p) === list.firstElementChild.dataset.post)
        )
          list.firstElementChild.remove();
        empty.hidden = true;
        list.append(postRow(m, view));
        settleArt();
        if (end || m.from === me) bottom();
        else {
          missed = true;
          moved();
        }
      },
      renamed(from, to) {
        if (unsent.has(from)) {
          unsent.set(to, unsent.get(from));
          unsent.delete(from);
        }
        if (key === from) key = to;
      },
      offline() {
        dialog.close();
        composer();
        pick.disabled = true;
      },
      unsent() {
        const all = new Map(unsent);
        if (key && box.value.trim()) all.set(key, box.value);
        return [...all];
      },
      // Unsent text moves to the main window instead of getting lost.
      handBack() {
        if (box.value.trim()) unsent.set(key, box.value);
        for (const [name, text] of unsent) {
          if (!channels.includes(name)) continue;
          const main = $("message"),
            here = name === channel && !main.disabled,
            old = here ? main.value : drafts.get(name),
            both = (old ? old + "\n" : "") + text;
          if (here) main.value = both.slice(0, main.maxLength);
          else drafts.set(name, both.slice(0, main.maxLength));
        }
        tabs();
      },
    };
  }

  /* ---- Following the main window ---- */
  function after(name, then) {
    const run = window[name];
    window[name] = (...args) => {
      const result = run(...args);
      then(...args);
      return result;
    };
  }
  after("add", (m) => {
    // Repeated and refused messages never reach the list.
    if (posts.at(-1) === m) chat?.add(m);
  });
  after("render", (preserve) => {
    if (preserve === true) chat?.render();
  });
  after("tabs", () => chat?.sync());
  after("notice", (text) => {
    for (const page of open.values())
      if (page.doc.hasFocus()) page.notice(text);
  });
  // No sound for messages being read over there.
  const inMain = isReading;
  window.isReading = (key) => inMain(key) || !!chat?.reading(key);
  api.listen((m) => {
    if (m.type === "welcome" && me && chat) chat.render();
  });
  $("popChat").onclick = popChat;
  $("popChat").setAttribute("aria-pressed", "false");
  // Like a party, the chat window waits for a reconnect that is under way.
  function left() {
    if (!chat || me) return;
    if (lastInvite) chat.offline();
    else chat.child.close();
  }
  new MutationObserver(() => {
    if ($("room").hidden) left();
  }).observe($("room"), { attributeFilter: ["hidden"] });
  $("modal").addEventListener("close", left);
  return {
    tile,
    unsent: () => chat?.unsent() || [],
    any: () => open.size > 0,
    renamed: (from, to) => chat?.renamed(from, to),
  };
})();

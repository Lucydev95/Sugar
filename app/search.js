"use strict";
// Search through the full channel history.

/* ---- Filters ---- */
// Words in any order. Quotes keep a phrase together.
const searchTerms = (text) =>
  [...text.toLowerCase().matchAll(/"([^"]+)"|([^\s"]+)/g)]
    .map((m) => [...(m[1] || m[2]).trim()].slice(0, 100).join(""))
    .filter(Boolean)
    .slice(0, 8);
const hasLink = (text) => /https?:\/\//.test(text);
function searchFields(root, change) {
  const row = el("div", null, "searchFields");
  function choice(id, title, items) {
    const s = el("select");
    s.id = id;
    s.setAttribute("aria-label", title);
    for (const [value, name] of items) s.add(new Option(name, value));
    s.onchange = change;
    row.append(s);
  }
  choice("findChannel", tr("Channel"), [
    ["", tr("Any channel")],
    ...channels.map((c) => [c, "#" + c]),
  ]);
  const people = new Map();
  for (const m of posts) people.set(m.from, m.name);
  for (const u of users) people.set(u.id, u.name);
  choice("findPerson", tr("Person"), [
    ["", tr("Anyone")],
    ...[...people].sort((a, b) => a[1].localeCompare(b[1])),
  ]);
  for (const [id, title] of [
    ["findAfter", tr("From")],
    ["findBefore", tr("To")],
  ]) {
    const l = el("label", title),
      d = el("input");
    d.type = "date";
    d.id = id;
    d.onchange = change;
    l.append(d);
    row.append(l);
  }
  toggle(row, "findLink", tr("Has a link"), {}).addEventListener(
    "change",
    change,
  );
  root.append(row);
}
function readSearch() {
  // Whole days in local time.
  const day = (id, add) => {
    const value = $(id).value;
    if (!value) return;
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d + add).getTime() || undefined;
  };
  const text = $("inboxQuery").value.trim();
  return {
    text,
    terms: searchTerms(text),
    channel: $("findChannel").value,
    from: $("findPerson").value,
    after: day("findAfter", 0),
    before: day("findBefore", 1),
    link: $("findLink").checked,
  };
}
const searchInputs = [
  "inboxQuery",
  "inboxMode",
  "findChannel",
  "findPerson",
  "findAfter",
  "findBefore",
];
function saveSearch() {
  if (!$("inboxResults")) return null;
  return {
    link: $("findLink").checked,
    ...Object.fromEntries(searchInputs.map((id) => [id, $(id).value])),
  };
}
function restoreSearch(saved) {
  for (const id of searchInputs)
    if (saved[id]) {
      $(id).value = saved[id];
      // The choice may be gone by now.
      if ($(id).selectedIndex < 0) $(id).selectedIndex = 0;
    }
  $("findLink").checked = !!saved.link;
}
function matchesSearch(m, text, f) {
  if (
    (f.channel && m.channel !== f.channel) ||
    (f.from && m.from !== f.from) ||
    m.time < f.after ||
    m.time >= f.before ||
    (f.link && !hasLink(text))
  )
    return false;
  const all = ("#" + m.channel + " " + m.name + " " + text).toLowerCase();
  return f.terms.every((t) => all.includes(t));
}
// Private chats only exist on this device and are searched here.
function* privateMatches(f) {
  const list = Object.entries(book).flatMap(([id, c]) =>
    c.messages.map((m, n) => ({
      id,
      n,
      text: m.text,
      time: m.time,
      from: m.mine ? me : id,
      title: m.mine ? tr("You to {0}", c.name) : c.name,
    })),
  );
  list.sort((a, b) => b.time - a.time);
  for (const m of list)
    if (
      matchesSearch({ ...m, name: m.title, channel: "" }, m.text, {
        ...f,
        channel: "",
      })
    )
      yield m;
}
// A part of the text around the first match, with every match marked.
function snippet(text, terms) {
  text = withoutGif(text);
  const out = el("span");
  const words = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = words.length && new RegExp(words.join("|"), "giu");
  const first = pattern ? text.search(pattern) : -1;
  if (first > 120) text = "…" + text.slice(first - 60);
  if (text.length > 220) text = text.slice(0, 220) + "…";
  let from = 0;
  for (const hit of pattern ? text.matchAll(pattern) : []) {
    out.append(text.slice(from, hit.index), el("mark", hit[0]));
    from = hit.index + hit[0].length;
  }
  out.append(text.slice(from));
  return smallEmojis(out);
}

/* ---- Older messages, read from the host ---- */
const pastPosts = (() => {
  let seq = 0,
    timer,
    patience,
    run = null, // the search on screen
    place = null; // the conversation on screen
  const position = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : null);
  // The host is not trusted to send well-formed messages.
  function clean(list) {
    if (!Array.isArray(list)) return [];
    const ok = (v, max) => typeof v === "string" && v && v.length <= max;
    return list
      .slice(0, 100)
      .filter(
        (p) =>
          p &&
          ok(p.from, 64) &&
          ok(p.id, 64) &&
          ok(p.name, 100) &&
          ok(p.text, 8000) &&
          channels.includes(p.channel) &&
          Number.isFinite(p.time) &&
          !meta.changes[keyOf(p)]?.deleted,
      )
      .map((p) => ({ ...p, type: "post", at: position(p.at) }));
  }
  function ask(m) {
    api.send({ ...m, seq: ++seq });
    clearTimeout(patience);
    patience = setTimeout(() => {
      if (run?.busy) {
        run.busy = false;
        run.error = tr("The host did not answer.");
        if ($("inboxResults") && $("modal").open) listInbox();
      }
      if (place?.busy) {
        place.busy = false;
        place.state(tr("The host did not answer. Try again."));
      }
    }, 15000);
    return seq;
  }
  function next() {
    const { terms, channel, from, after, before, link } = run.filter;
    run.busy = true;
    run.error = "";
    run.seq = ask({
      type: "search",
      terms,
      channel,
      from,
      after,
      before,
      link,
      cursor: run.cursor,
    });
  }
  // The search in the inbox changed. Loaded messages show at once, older ones follow.
  function changed() {
    clearTimeout(timer);
    run = null;
    const filter = readSearch();
    if (
      $("inboxMode").value !== "All messages" ||
      !(
        filter.terms.length ||
        filter.channel ||
        filter.from ||
        filter.after ||
        filter.before ||
        filter.link
      )
    )
      return;
    run = { filter, items: [], keys: new Set(), busy: true, error: "" };
    if (!hostHas("search")) return (run.busy = false);
    const mine = run;
    timer = setTimeout(() => {
      if (run === mine && $("inboxResults") && $("modal").open) next();
    }, 250);
  }
  function found() {
    if (!run) return [];
    const loaded = new Set(posts.map(keyOf));
    return run.items.filter(
      (p) =>
        !loaded.has(keyOf(p)) &&
        channels.includes(p.channel) &&
        !meta.changes[keyOf(p)]?.deleted,
    );
  }
  // Describes the state of the search, and continues it until the list is full.
  function progress(total, limit) {
    const line = $("inboxState");
    line.replaceChildren();
    if (!run) return false;
    if (!hostHas("search")) {
      line.textContent = tr(
        "Only the messages loaded here were searched. The host needs a newer Sugar to search the full history.",
      );
      return false;
    }
    if (run.error) {
      line.textContent = run.error + " ";
      button(line, tr("Try again"), () => {
        next();
        listInbox();
      });
      return true;
    }
    if (!run.busy && run.cursor != null && total <= limit) next();
    if (!run.busy) {
      line.textContent =
        run.cursor == null ? tr("The full history was searched.") : "";
      return false;
    }
    line.textContent = tr(
      "Searching older messages…{0}",
      run.reach
        ? tr(" Back to {0}.", new Date(run.reach).toLocaleDateString(tr.locale))
        : "",
    );
    return true;
  }
  function answer(m) {
    if (m.type === "search" && run && m.seq === run.seq) {
      run.busy = false;
      if (typeof m.error === "string") run.error = m.error.slice(0, 200) + ".";
      else {
        const cursor = position(m.cursor);
        // An answer that does not get further would repeat forever.
        run.stuck =
          cursor != null && cursor === run.cursor ? (run.stuck || 0) + 1 : 0;
        run.cursor = run.stuck > 50 ? null : cursor;
        if (Number.isFinite(m.reach)) run.reach = m.reach;
        for (const p of clean(m.posts))
          if (!run.keys.has(keyOf(p))) {
            run.keys.add(keyOf(p));
            run.items.push(p);
          }
      }
      if ($("inboxResults") && $("modal").open) listInbox();
      else run = null;
    }
    if (m.type === "context" && place && m.seq === place.seq) place.answer(m);
  }

  // Goes to a message: in its channel while it is loaded, otherwise in a view of its own.
  function show(m, back) {
    const key = keyOf(m);
    if (!posts.some((p) => keyOf(p) === key)) return open(m, back);
    if ($("modal").open) $("modal").close();
    select(posts.find((p) => keyOf(p) === key).channel);
    jump(key);
  }
  function open(m, back) {
    if (!hostHas("search"))
      return notice(
        tr(
          "This message is older than the loaded history. The host needs a newer Sugar to open it.",
        ),
      );
    const key = keyOf(m),
      root = modal(tr("Message history"));
    $("modal").className = "wide";
    const older = button(root, tr("Show older"), () => load("before")),
      list = el("div"),
      newer = button(root, tr("Show newer"), () => load("after")),
      status = el("p", tr("Opening…")),
      foot = el("div", null, "contextFoot");
    older.id = "contextOlder";
    newer.id = "contextNewer";
    older.hidden = newer.hidden = true;
    list.id = "contextPosts";
    list.tabIndex = 0;
    list.setAttribute("aria-label", tr("Messages around the one you opened"));
    status.setAttribute("role", "status");
    newer.before(list);
    root.append(status, foot);
    if (back) button(foot, tr("Back to results"), () => openInbox(back));
    const view = (place = {
      ends: { before: null, after: null },
      shown: new Set(),
      state: (text) => {
        status.textContent = text;
        status.hidden = !text;
      },
    });
    cleanup = () => {
      if (place === view) place = null;
    };
    function request(m) {
      view.busy = true;
      view.last = m;
      view.seq = ask({ type: "context", ...m });
    }
    function load(side) {
      if (view.busy) return;
      view.state(tr("Loading…"));
      request({ channel: view.channel, [side]: view.ends[side] });
    }
    function draw(items, first) {
      const nodes = [];
      for (const p of items)
        if (!view.shown.has(keyOf(p))) {
          view.shown.add(keyOf(p));
          nodes.push(oldPost(p));
        }
      const height = list.scrollHeight;
      first ? list.prepend(...nodes) : list.append(...nodes);
      if (first) list.scrollTop += list.scrollHeight - height;
      return nodes;
    }
    view.answer = (m) => {
      view.busy = false;
      const side =
        "before" in view.last ? "before" : "after" in view.last ? "after" : "";
      if (m.wait === true) return request(view.last);
      if (position(m.seek) != null) {
        view.state(tr("Looking through older messages…"));
        return request({ ...view.last, at: undefined, seek: m.seek });
      }
      const items = clean(m.posts);
      if (side) {
        const end = position(side === "before" ? m.older : m.newer);
        view.ends[side] = end;
        const nodes = draw(items, side === "before");
        // Quiet channels can have long stretches of other channels in between.
        if (!nodes.length && end != null) return load(side);
        view.state("");
      } else {
        const target = items.find((p) => keyOf(p) === key);
        if (!target)
          return view.state(
            tr(
              "This message is no longer available. It was deleted, or its channel is closed to you.",
            ),
          );
        view.channel = target.channel;
        $("heading").textContent = "#" + target.channel;
        view.ends = { before: position(m.older), after: position(m.newer) };
        draw(items, false);
        view.state("");
        const at = [...list.children].find((a) => a.dataset.post === key);
        at.classList.add("contextTarget");
        at.scrollIntoView({ block: "center" });
        button(foot, tr("Go to #{0}", target.channel), () => {
          $("modal").close();
          select(target.channel);
        });
      }
      older.hidden = view.ends.before == null;
      newer.hidden = view.ends.after == null;
    };
    request({ from: m.from, id: m.id, at: position(m.at) ?? undefined });
  }
  function oldPost(p) {
    const m = { ...p, text: visibleText(p) },
      a = el("article"),
      d = el("div");
    d.append(
      el("b", m.name),
      el(
        "time",
        new Date(m.time).toLocaleString(tr.locale, {
          dateStyle: "medium",
          timeStyle: "short",
        }),
      ),
      el("p", m.text),
    );
    const face = portrait(member(m.from) || { name: m.name });
    // A quote opens behind this dialog, or in its own history.
    decorate(a, d, m, {
      ...mainView,
      jump(key) {
        const quoted = posts.find((x) => keyOf(x) === key);
        if (quoted) show(quoted);
      },
    });
    if (p.edited === true && !meta.changes[keyOf(p)]?.edited)
      d.querySelector("time").append(tr(" · edited"));
    d.firstElementChild.style.color =
      face.style.backgroundColor || "var(--aqua)";
    d.querySelector(".addReaction")?.remove();
    // The host only accepts changes to recent messages.
    for (const b of d.querySelectorAll(".messageTools button"))
      if (!b.classList.contains("bookmarkTool")) b.remove();
    for (const b of d.querySelectorAll(".reaction")) b.disabled = true;
    a.append(face, d);
    return a;
  }
  function reset() {
    clearTimeout(timer);
    clearTimeout(patience);
    run = place = null;
  }
  return { changed, found, progress, answer, show, open, reset };
})();
$("search").title = tr(
  "Filter this channel. Press Enter to search its full history.",
);
$("search").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || !me) return;
  const inboxQuery = $("search").value;
  $("search").value = "";
  render();
  openInbox({ inboxQuery, findChannel: channel });
});

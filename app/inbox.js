"use strict";
// Keep drafts and reading state scoped to this connection, including on shared PCs.
const drafts = new Map(),
  pendingPosts = new Set();
function resetInbox() {
  drafts.clear();
  pendingPosts.clear();
  $("message").value = "";
  $("search").value = "";
}
const mentionsMe = (m) => !!mentionKind(m);
function insertMention(name) {
  const box = $("message");
  const tag =
    (box.selectionStart && !/\s/.test(box.value[box.selectionStart - 1])
      ? " "
      : "") +
    "@" +
    name +
    " ";
  if (
    box.value.length + tag.length - (box.selectionEnd - box.selectionStart) >
    box.maxLength
  )
    return notice(tr("Message is too long"));
  box.setRangeText(tag, box.selectionStart, box.selectionEnd, "end");
  $("modal").close();
  box.focus();
}
function updateInbox() {
  const counts = new Map(),
    tags = new Set();
  let loud = 0;
  for (const m of posts) {
    if (!pendingPosts.has(keyOf(m))) continue;
    counts.set(m.channel, (counts.get(m.channel) || 0) + 1);
    if (channelMuted(m.channel)) continue;
    loud++;
    if (mentionsMe(m)) tags.add(m.channel);
  }
  $("inboxCount").textContent = loud || "";
  $("inboxCount").hidden = !loud;
  if ($("inboxResults") && $("modal").open) listInbox();
  return { counts, tags };
}
// Rows shown so far. New messages redraw the list without shrinking it.
let inboxLimit = 40;
function openInbox(start = {}) {
  const root = modal(tr("Server inbox"));
  $("modal").className = "wide";
  const query = el("input");
  query.type = "search";
  query.id = "inboxQuery";
  query.maxLength = 200;
  query.placeholder = tr("Search messages, names and #channels");
  query.setAttribute("aria-label", query.placeholder);
  const filters = el("div", null, "inboxFilters");
  const mode = el("select");
  mode.id = "inboxMode";
  mode.setAttribute("aria-label", tr("Show messages"));
  for (const text of [
    "All messages",
    "Unread",
    "Mentions",
    "Pinned",
    "Private messages",
  ])
    mode.add(new Option(tr.said(text), text));
  const results = el("div");
  results.id = "inboxResults";
  filters.append(mode);
  button(filters, tr("Mark all read"), () => {
    pendingPosts.clear();
    tabs();
  });
  button(filters, tr("Bookmarks"), openBookmarks, "bookmark").id =
    "inboxBookmarks";
  root.append(query, filters);
  const state = el("small");
  state.id = "inboxState";
  state.setAttribute("role", "status");
  const change = () => {
    inboxLimit = 40;
    pastPosts.changed();
    listInbox();
  };
  searchFields(root, change);
  root.append(state, results);
  query.oninput = mode.onchange = change;
  inboxLimit = 40;
  restoreSearch(start);
  change();
  query.focus();
}
function listInbox() {
  const limit = inboxLimit;
  const filter = readSearch();
  const mode = $("inboxMode").value;
  const results = $("inboxResults"),
    focused = results.contains(document.activeElement)
      ? document.activeElement
      : null,
    top = $("modal").scrollTop,
    inner = results.scrollTop;
  results.replaceChildren();
  let total = 0;
  function row(key, title, body, open) {
    if (++total > limit) return;
    const b = button(results, "", open);
    b.className = "inboxResult";
    b.dataset.post = key;
    b.append(el("small", title), snippet(body, filter.terms));
  }
  if (mode === "Private messages")
    for (const m of privateMatches(filter))
      row(
        "dm/" + m.id + "/" + m.n,
        tr(
          "Private · {0} · {1}",
          m.title,
          new Date(m.time).toLocaleString(tr.locale),
        ),
        m.text,
        () => directChat(m.id),
      );
  else {
    const open = (m) => () => pastPosts.show(m, saveSearch());
    const title = (m) =>
      "#" +
      m.channel +
      " · " +
      m.name +
      " · " +
      new Date(m.time).toLocaleString(tr.locale);
    for (let i = posts.length - 1; i >= 0; i--) {
      const m = posts[i],
        key = keyOf(m),
        fresh = pendingPosts.has(key);
      if (
        (mode === "Unread" && !fresh) ||
        (mode === "Mentions" && !mentionsMe(m)) ||
        (mode === "Pinned" && !meta.changes[key]?.pinned)
      )
        continue;
      const body = visibleText(m);
      if (!matchesSearch(m, body, filter)) continue;
      row(key, (fresh ? "●  " : "") + title(m), body, open(m));
    }
    if (mode === "All messages")
      for (const m of pastPosts.found())
        row(keyOf(m), title(m), m.text, open(m));
  }
  const more = mode === "All messages" && pastPosts.progress(total, limit);
  if (mode !== "All messages")
    $("inboxState").textContent =
      mode === "Private messages"
        ? tr(
            "Searched on this device only. Private chats never go to the host.",
          )
        : tr("From the recent messages loaded here.");
  if (!total && !more)
    results.append(
      el(
        "p",
        mode === "Unread" && !filter.text
          ? tr("You’re all caught up.")
          : tr("No matching messages."),
      ),
    );
  if (total > limit)
    button(results, tr("Show more"), () => {
      inboxLimit += 40;
      listInbox();
      results.children[limit]?.focus();
    }).id = "inboxMore";
  if (focused) {
    const same = [...results.children].find((e) =>
      focused.id
        ? e.id === focused.id
        : e.dataset.post === focused.dataset.post,
    );
    (same || $("inboxQuery")).focus({ preventScroll: true });
  }
  $("modal").scrollTop = top;
  results.scrollTop = inner;
}
$("inbox").onclick = () => openInbox();
document.addEventListener("keydown", (e) => {
  if (
    !me ||
    $("modal").open ||
    !(api.mac ? e.metaKey : e.ctrlKey) ||
    e.key.toLowerCase() !== "k"
  )
    return;
  e.preventDefault();
  openInbox();
});

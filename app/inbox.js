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
function mentionsMe(m) {
  if (m.from === me) return false;
  const name = member(me)?.name || $("nickname").value.trim();
  if (!name) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    "(^|[^\\p{L}\\p{N}_])@" + escaped + "(?![\\p{L}\\p{N}_])",
    "iu",
  ).test(visibleText(m));
}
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
    return notice("Message is too long");
  box.setRangeText(tag, box.selectionStart, box.selectionEnd, "end");
  $("modal").close();
  box.focus();
}
function updateInbox() {
  const counts = new Map(),
    tags = new Set();
  for (const m of posts) {
    if (!pendingPosts.has(keyOf(m))) continue;
    counts.set(m.channel, (counts.get(m.channel) || 0) + 1);
    if (mentionsMe(m)) tags.add(m.channel);
  }
  $("inboxCount").textContent = pendingPosts.size || "";
  $("inboxCount").hidden = !pendingPosts.size;
  if ($("inboxResults") && $("modal").open) listInbox();
  return { counts, tags };
}
// Rows shown so far. New messages redraw the list without shrinking it.
let inboxLimit = 40;
function openInbox() {
  const root = modal("Server inbox");
  const query = el("input");
  query.type = "search";
  query.id = "inboxQuery";
  query.placeholder = "Search all loaded channels";
  query.setAttribute("aria-label", query.placeholder);
  const filters = el("div", null, "inboxFilters");
  const mode = el("select");
  mode.id = "inboxMode";
  mode.setAttribute("aria-label", "Show messages");
  for (const text of ["All messages", "Unread", "Mentions", "Pinned"])
    mode.add(new Option(text, text));
  const results = el("div");
  results.id = "inboxResults";
  filters.append(mode);
  button(filters, "Mark all read", () => {
    pendingPosts.clear();
    tabs();
  });
  root.append(query, filters, results);
  query.oninput = mode.onchange = () => {
    inboxLimit = 40;
    listInbox();
  };
  inboxLimit = 40;
  listInbox();
  query.focus();
}
function listInbox() {
  const limit = inboxLimit;
  const query = $("inboxQuery").value.trim().toLowerCase();
  const mode = $("inboxMode").value;
  const results = $("inboxResults"),
    focused = results.contains(document.activeElement)
      ? document.activeElement
      : null,
    top = $("modal").scrollTop;
  results.replaceChildren();
  let total = 0;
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
    if (
      !("#" + m.channel + " " + m.name + " " + body)
        .toLowerCase()
        .includes(query)
    )
      continue;
    if (++total > limit) break;
    const b = button(results, "", () => {
      $("modal").close();
      select(m.channel);
      jump(key);
    });
    b.className = "inboxResult";
    b.dataset.post = key;
    b.append(
      el(
        "small",
        (fresh ? "●  " : "") +
          "#" +
          m.channel +
          " · " +
          m.name +
          " · " +
          new Date(m.time).toLocaleString(),
      ),
      el("span", body.slice(0, 200)),
    );
  }
  if (!total)
    results.append(
      el(
        "p",
        mode === "Unread" && !query
          ? "You’re all caught up."
          : "No matching messages.",
      ),
    );
  if (total > limit)
    button(results, "Show more", () => {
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
}
$("inbox").onclick = openInbox;
document.addEventListener("keydown", (e) => {
  if (!me || $("modal").open || !e.ctrlKey || e.key.toLowerCase() !== "k")
    return;
  e.preventDefault();
  openInbox();
});

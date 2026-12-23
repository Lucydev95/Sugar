"use strict";
// Messages saved on this device.
const bookmarkLimit = 500;
let savedPosts;
function bookmarks() {
  if (savedPosts?.owner === me) return savedPosts.list;
  let list = [];
  try {
    list = JSON.parse(localStorage["bookmarks." + me] || "[]");
  } catch {}
  savedPosts = {
    owner: me,
    list: (Array.isArray(list) ? list : []).filter(
      (b) =>
        b &&
        ["from", "id", "name", "channel", "text"].every(
          (k) => typeof b[k] === "string",
        ) &&
        b.name,
    ),
  };
  return savedPosts.list;
}
function storeBookmarks(list) {
  try {
    localStorage["bookmarks." + me] = JSON.stringify(list);
  } catch {
    notice(tr("Local storage full. Remove some bookmarks first."));
    return false;
  }
  savedPosts = { owner: me, list };
  return true;
}
const bookmarked = (key) => bookmarks().some((b) => keyOf(b) === key);
function toggleBookmark(m) {
  const list = bookmarks(),
    key = keyOf(m);
  if (bookmarked(key)) {
    if (storeBookmarks(list.filter((b) => keyOf(b) !== key)))
      notice(tr("Bookmark removed"));
    return;
  }
  if (list.length >= bookmarkLimit)
    return notice(
      tr("You have {0} bookmarks. Remove some first.", bookmarkLimit),
    );
  const { from, id, name, channel, time } = m;
  if (
    storeBookmarks([
      ...list,
      {
        from,
        id,
        name,
        channel,
        time,
        text: visibleText(m),
        saved: Date.now(),
        note: "",
      },
    ])
  )
    notice(tr("Bookmarked on this device"));
}
function bookmarkTool(actions, m) {
  const key = keyOf(m);
  const b = button(
    actions,
    "",
    () => {
      toggleBookmark(m);
      markBookmarks();
    },
    "bookmark",
  );
  b.classList.add("bookmarkTool");
  b.mark = () => {
    const on = bookmarked(key);
    b.classList.toggle("on", on);
    b.title = on ? tr("Remove bookmark") : tr("Bookmark");
    b.setAttribute("aria-label", b.title);
  };
  b.mark();
}
// The same message can be on screen in the chat window too.
function markBookmarks() {
  for (const b of everywhere(".bookmarkTool")) b.mark();
}
// Known deletions and edits also apply to the saved copies.
function syncBookmarks() {
  if (!me) return;
  const list = bookmarks();
  let changed = false;
  const next = list.flatMap((b) => {
    const c = meta.changes[keyOf(b)];
    if (c?.deleted) {
      changed = true;
      return [];
    }
    if (!c?.edited || c.edited === b.text) return [b];
    changed = true;
    return [{ ...b, text: c.edited }];
  });
  if (changed) {
    storeBookmarks(next);
    if ($("bookmarkList") && $("modal").open) drawBookmarks();
  }
}
function moveBookmarks(from, to) {
  if (bookmarks().some((b) => b.channel === from))
    storeBookmarks(
      bookmarks().map((b) => (b.channel === from ? { ...b, channel: to } : b)),
    );
}
function openBookmarks() {
  const root = modal(tr("Bookmarks"));
  $("modal").className = "wide";
  const query = el("input");
  query.type = "search";
  query.id = "bookmarkQuery";
  query.placeholder = tr("Search bookmarks and notes");
  query.setAttribute("aria-label", query.placeholder);
  query.oninput = drawBookmarks;
  const list = el("div");
  list.id = "bookmarkList";
  root.append(
    query,
    el(
      "small",
      tr(
        "Only you can see these. They are saved as readable copies on this device, for this server.",
      ),
    ),
    list,
  );
  drawBookmarks();
  query.focus();
}
function drawBookmarks() {
  const root = $("bookmarkList"),
    terms = searchTerms($("bookmarkQuery").value);
  // A note that is being typed is kept when the list changes.
  const typing = document.activeElement?.matches("#bookmarkList input")
    ? document.activeElement
    : null;
  typing?.onchange();
  root.replaceChildren();
  for (const b of [...bookmarks()].reverse()) {
    const key = keyOf(b),
      text = ["#" + b.channel, b.name, b.text, b.note].join(" ").toLowerCase();
    if (!terms.every((t) => text.includes(t))) continue;
    const row = el("section", null, "bookmark");
    row.dataset.post = key;
    row.append(
      el(
        "small",
        "#" +
          b.channel +
          " · " +
          b.name +
          " · " +
          new Date(b.time).toLocaleString(tr.locale),
      ),
      snippet(b.text, terms),
    );
    const note = el("input");
    note.maxLength = 200;
    note.placeholder = tr("Add a note");
    note.setAttribute("aria-label", tr("Note for the message by {0}", b.name));
    note.value = b.note || "";
    note.onchange = () =>
      storeBookmarks(
        bookmarks().map((x) =>
          keyOf(x) === key ? { ...x, note: note.value.trim() } : x,
        ),
      );
    note.onkeydown = (e) => {
      if (e.key === "Enter") note.blur();
    };
    const foot = el("div", null, "bookmarkFoot");
    foot.append(note);
    button(foot, tr("Jump to message"), () => pastPosts.show(b), "arrow-right");
    const x = button(
      foot,
      "",
      () => {
        if (!storeBookmarks(bookmarks().filter((v) => keyOf(v) !== key)))
          return;
        drawBookmarks();
        markBookmarks();
        $("bookmarkQuery").focus();
      },
      "x",
    );
    x.title = tr("Remove bookmark");
    x.setAttribute("aria-label", x.title);
    row.append(foot);
    root.append(row);
  }
  if (typing) {
    const key = typing.closest(".bookmark").dataset.post,
      next = [...root.children].find((r) => r.dataset.post === key);
    const field = next?.querySelector("input");
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(typing.selectionStart, typing.selectionEnd);
  }
  if (!root.children.length)
    root.append(
      el(
        "p",
        terms.length
          ? tr("No matching bookmarks.")
          : tr(
              "Point at a message and choose the bookmark icon to keep it here.",
            ),
      ),
    );
}
$("bookmarks").onclick = openBookmarks;

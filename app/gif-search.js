"use strict";
// GIFs from KLIPY: the search in the picker, and showing the ones people send.
// A sent GIF is a message with only its address, so older versions show a link.
// prefs.klipy is null until the person chooses, then true or false.
const gifAddress = (text) => (klipy.key ? klipy.picture(text) : "");
// For quotes, alerts and lists, which show no pictures.
const withoutGif = (text) => (gifAddress(text) ? tr("Sent a GIF") : text);
const gifSearchOffered = () => !!klipy.key && prefs.klipy !== false;

function allowGifs(allow) {
  prefs.klipy = allow;
  remember();
  gifChoiceChanged();
}
// Boxes that were opened one by one stay open.
function gifChoiceChanged() {
  for (const box of everywhere(".klipyGif")) box.settle();
  for (const refresh of [...openPickers.values()]) refresh();
}

/* ---- Pictures ---- */
// A picture from elsewhere cannot be copied, only drawn, so its first frame goes
// on a canvas in front while motion is off or the window is hidden.
function gifPicture(url, title) {
  const box = el("span", null, "gifPicture"),
    img = el("img"),
    still = el("canvas");
  let pointed = false;
  img.alt = title;
  img.loading = "lazy";
  img.draggable = false;
  img.referrerPolicy = "no-referrer";
  still.setAttribute("aria-hidden", "true");
  box.move = () => {
    const stop =
      img.naturalWidth > 0 &&
      (hiddenPages.has(box.ownerDocument) || (calm() && !pointed));
    if (stop && !still.drawn) {
      still.width = img.naturalWidth;
      still.height = img.naturalHeight;
      still.getContext("2d").drawImage(img, 0, 0);
      still.drawn = true;
    }
    box.classList.toggle("still", stop);
  };
  box.point = (on) => {
    pointed = on;
    box.move();
  };
  box.onmouseenter = () => box.point(true);
  box.onmouseleave = () => box.point(false);
  img.onload = box.move;
  img.onerror = () => {
    box.classList.add("failed");
    box.replaceChildren(el("small", tr("This GIF could not be loaded.")));
  };
  box.append(img, still);
  img.src = url;
  return box;
}
function settleGifs() {
  for (const box of everywhere(".gifPicture")) box.move();
}
// Loading a picture shows KLIPY the reader's IP address, so it waits for a yes.
function gifMessage(url) {
  const box = el("span", null, "klipyGif");
  let once = false,
    shown;
  box.settle = () => {
    const show = once || prefs.klipy === true;
    if (show === shown) return;
    shown = show;
    // The GIF is taller than the question. Whoever reads the newest message stays there.
    const feed = box.closest("#feed"),
      atEnd =
        feed && feed.scrollHeight - feed.scrollTop - feed.clientHeight < 45;
    fill(show);
    if (atEnd) feed.scrollTop = feed.scrollHeight;
  };
  function fill(show) {
    box.classList.toggle("asking", !show);
    if (show)
      return box.replaceChildren(
        gifPicture(url, "GIF"),
        el("small", tr("GIF from KLIPY")),
      );
    box.replaceChildren(
      el("b", tr("GIF from KLIPY")),
      el("small", tr(
          "Loading it shows KLIPY your IP address. KLIPY may track it for statistics and ads.",
        )),
    );
    const row = group(box, "gifChoices");
    button(row, tr("Show"), () => {
      once = true;
      box.settle();
    });
    if (prefs.klipy !== false)
      button(row, tr("Always show"), () => allowGifs(true)).className =
        "primary";
  }
  box.settle();
  return box;
}

/* ---- Search ---- */
function gifQuestion(list) {
  const box = el("div", null, "gifQuestion");
  box.append(
    el("h4", tr("Search GIFs with KLIPY?")),
    el(
      "p",
      tr(
        "KLIPY is an outside company with its own rules. It did not make or approve Sugar. It gets the words you search for and your IP address. GIFs that others send you load from KLIPY too. It never gets your name or your messages.",
      ),
    ),
    el(
      "b",
      tr(
        "Sugar doesn't track you, but KLIPY may. It can use your searches and IP address for statistics and ads.",
      ),
      "gifNotice",
    ),
    el(
      "p",
      tr(
        "KLIPY is for people aged 13 or older, and 16 or older in the EU. You can turn this off again in Settings, under Network & updates.",
      ),
    ),
  );
  const row = group(box, "row");
  const yes = button(row, tr("Accept and turn on"), () => allowGifs(true), "check");
  yes.id = "gifsOn";
  yes.className = "primary";
  button(row, tr("Keep off"), () => allowGifs(false), "x").id = "gifsOff";
  button(
    row,
    tr("Its privacy policy"),
    () => api.openPage("klipy"),
    "external-link",
  );
  list.replaceChildren(box);
}
const gifProblems = {
  busy: tr("Too many searches right now. Try again in a while."),
  failed: tr(
    "KLIPY could not be reached. Check your connection and try again.",
  ),
  off: tr("GIF search is not available in this version."),
};
// One for each open picker. `changed` runs after new results are drawn.
function gifSearch(list, changed) {
  let query = null,
    grid,
    page = 0,
    more = false,
    busy = false,
    turn = 0,
    timer;
  const status = el("p", null, "gifStatus");
  status.setAttribute("role", "status");
  const alive = (mine) => mine === turn && list.isConnected;
  function say(text, again) {
    status.replaceChildren(text);
    if (again) button(status, tr("Try again"), again, "refresh-cw");
  }
  async function load() {
    if (busy) return;
    busy = true;
    const mine = turn;
    say(tr("Loading…"));
    const answer = await api
      .gifSearch({ query, page: page + 1 })
      .catch(() => ({ problem: "failed" }));
    if (!alive(mine)) return;
    busy = false;
    if (answer.problem) return say(gifProblems[answer.problem], load);
    page++;
    more = answer.more && page < 20;
    for (const gif of answer.items) {
      const cell = el("button", null, "cell gifCell");
      cell.type = "button";
      cell.tabIndex = -1;
      cell.gif = gif;
      cell.setAttribute("aria-label", gif.title || "GIF");
      cell.append(gifPicture(gif.small, ""));
      cell.onfocus = () => cell.firstChild.point?.(true);
      cell.onblur = () => cell.firstChild.point?.(false);
      grid.append(cell);
    }
    say(grid.childElementCount ? "" : tr("Nothing found."));
    changed();
    nearEnd();
  }
  function nearEnd() {
    if (
      more &&
      grid?.isConnected &&
      list.scrollTop + list.clientHeight > list.scrollHeight - 300
    )
      load();
  }
  list.addEventListener("scroll", nearEnd);
  return {
    // Safe to call often: the same words are searched only once.
    show(text) {
      if (text === query && grid?.isConnected) return;
      const wait = query === null || !text ? 0 : 450;
      if (text !== query || !grid) {
        turn++;
        query = text;
        page = 0;
        more = busy = false;
        grid = el("div", null, "gifGrid");
        clearTimeout(timer);
        say(tr("Loading…"));
        timer = setTimeout(() => list.isConnected && load(), wait);
      }
      list.replaceChildren(grid, status);
      list.scrollTop = 0;
    },
    // Words still being typed are not sent after leaving the search.
    leave() {
      if (query === null) return;
      clearTimeout(timer);
      if (!page) {
        turn++;
        query = null;
        busy = false;
      }
    },
  };
}
// Sends the GIF as a message of its own. A half-written message stays.
function sendGif(view, gif) {
  const box = view.box,
    draft = box.value;
  box.value = gif.url;
  box.form.requestSubmit();
  box.value = draft;
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

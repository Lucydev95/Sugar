"use strict";
// Polls in text channels, and the + menu beside the message box.
const pollStates = new Map(),
  pollsAsked = new Set(),
  // What was sent since the host last described a poll.
  votesSent = new WeakMap();
// The host's clock decides when polls close and events start.
let clockSkew = 0;
const hostNow = () => Date.now() + clockSkew;
function setHostClock(now) {
  if (Number.isFinite(now)) clockSkew = now - Date.now();
}
// A dialog that stays open until the host accepted or refused what it sent.
let postForm = null;
function submitForm(form, id, done) {
  const go = form.querySelector(".primary"),
    problem = form.querySelector(".problem");
  const end = () => {
    clearTimeout(timer);
    if (postForm === mine) postForm = null;
    go.disabled = false;
  };
  const mine = {
    id,
    open: () => form.isConnected && $("modal").open,
    done() {
      end();
      if (mine.open()) done();
    },
    fail(text) {
      end();
      problem.textContent = text;
    },
  };
  const timer = setTimeout(
    () => mine.fail(tr("The host did not answer. Try again.")),
    10000,
  );
  go.disabled = true;
  postForm = mine;
}
function pollOf(m) {
  const p = m.type === "post" && m.poll;
  const text = (s, max) => typeof s === "string" && s && s.length <= max;
  if (
    !p ||
    !text(p.question, 400) ||
    !Array.isArray(p.options) ||
    p.options.length < 2 ||
    p.options.length > 10 ||
    !p.options.every((o) => text(o, 160))
  )
    return null;
  return {
    question: p.question,
    options: p.options,
    many: p.many === true,
    anonymous: p.anonymous === true,
  };
}
function pollState(s) {
  const whole = (n) => Number.isSafeInteger(n) && n >= 0;
  if (
    !s ||
    !Array.isArray(s.counts) ||
    !s.counts.every(whole) ||
    !whole(s.voters)
  )
    return null;
  return {
    counts: s.counts,
    voters: s.voters,
    mine: Array.isArray(s.mine) ? s.mine.filter(whole) : [],
    who: Array.isArray(s.who)
      ? s.who.map((l) =>
          Array.isArray(l)
            ? l.map((w) => String(w?.name || tr("Someone")))
            : [],
        )
      : null,
    closed: s.closed === true,
    ends: Number.isFinite(s.ends) ? s.ends : null,
  };
}
function pollEvent(m) {
  setHostClock(m.now);
  if (m.all) pollStates.clear();
  for (const [key, s] of Object.entries(m.polls || {}))
    pollStates.set(key, pollState(s));
  for (const box of everywhere(".poll"))
    if (m.all || box.dataset.poll in (m.polls || {})) box.update();
}
function drawPoll(text, m, view) {
  const poll = pollOf(m);
  if (!poll) return false;
  const key = keyOf(m),
    ref = { from: m.from, id: m.id },
    box = el("div", null, "poll");
  box.dataset.poll = key;
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", tr("Poll: {0}", poll.question));
  box.append(
    smallEmojis(el("b", poll.question)),
    el(
      "small",
      (poll.many ? tr("Choose one or more") : tr("Choose one")) +
        (poll.anonymous ? tr(" · Anonymous") : ""),
    ),
  );
  const state = () => pollStates.get(key);
  const rows = poll.options.map((title, i) => {
    const b = button(box, "", () => {
      const s = state();
      if (!s) return;
      // A second quick click builds on the first one, not on the last answer.
      const mine = votesSent.get(s) || s.mine,
        on = mine.includes(i),
        rest = poll.many ? mine.filter((n) => n !== i) : [],
        choices = on ? rest : [...rest, i];
      votesSent.set(s, choices);
      api.send({
        type: "poll",
        op: "vote",
        ...ref,
        choices,
      });
    });
    b.className = "pollOption";
    const fill = el("i"),
      share = el("span", "", "pollShare");
    b.append(
      fill,
      el("span", "", "pollMark"),
      smallEmojis(el("span", title, "pollText")),
      share,
    );
    return { b, fill, share, title };
  });
  const foot = el("div", null, "pollFoot"),
    info = el("small");
  foot.append(info);
  box.append(foot);
  const voters = button(foot, tr("Show votes"), () =>
      showVoters(poll, state(), view),
    ),
    end = button(foot, tr("Close poll"), () => {
      const root = view.modal(tr("Close this poll?"));
      root.append(
        el("p", tr("Nobody can vote after that. The results stay visible.")),
      );
      button(
        root,
        tr("Close poll"),
        () => {
          api.send({ type: "poll", op: "close", ...ref });
          view.close();
        },
        "check",
      );
      button(root, tr("Keep it open"), () => view.close());
    });
  box.update = () => {
    const s = state(),
      known = s?.counts.length === poll.options.length,
      reader = roleOf(me) === "Reader";
    rows.forEach(({ b, fill, share, title }, i) => {
      const n = known ? s.counts[i] : 0,
        part = n && s.voters ? Math.round((n / s.voters) * 100) : 0,
        mine = known && s.mine.includes(i);
      b.setAttribute("aria-pressed", String(mine));
      b.setAttribute(
        "aria-label",
        title +
          (known
            ? ", " + tr.count(n, "{0} vote", "{0} votes") + ", " + part + "%"
            : ""),
      );
      b.disabled = !known || s.closed || reader;
      b.title =
        known && s.who?.[i]?.length ? s.who[i].slice(0, 12).join(", ") : "";
      b.classList.toggle(
        "leading",
        known && s.closed && n > 0 && n === Math.max(...s.counts),
      );
      fill.style.width = part + "%";
      share.textContent = known ? n + " · " + part + "%" : "";
    });
    info.textContent = known
      ? tr.count(s.voters, "{0} voter", "{0} voters") +
        " · " +
        (s.closed
          ? tr("Closed")
          : reader
            ? tr("Your role can't vote")
            : s.ends
              ? tr("Closes {0}", eventDate(s.ends))
              : s.mine.length
                ? tr("Click your choice again to withdraw it")
                : tr("Open"))
      : s === undefined
        ? tr("Loading results…")
        : tr("The results are no longer kept.");
    voters.hidden = !known || !s.who || !s.voters;
    end.hidden = !known || s.closed || !(m.from === me || manager());
  };
  box.update();
  if (state() === undefined && !pollsAsked.has(key))
    // Only old posts still lack a result after this.
    setTimeout(() => {
      if (state() !== undefined || pollsAsked.has(key) || !me) return;
      pollsAsked.add(key);
      api.send({ type: "poll", op: "get", ...ref });
    }, 1500);
  text.replaceWith(box);
  return true;
}
function showVoters(poll, s, view) {
  const root = view.modal(tr("Votes"));
  root.append(smallEmojis(el("p", poll.question)));
  poll.options.forEach((title, i) => {
    const names = s.who[i] || [];
    root.append(
      smallEmojis(el("h4", title + " · " + names.length)),
      el("p", names.join(", ") || tr("Nobody yet")),
    );
  });
}
// The poll that is being written. Its channel can get another name meanwhile.
let pollDraft = null;
function pollRenamed(from, to) {
  if (pollDraft?.channel !== from) return;
  pollDraft.channel = to;
  if (pollDraft.open()) $("heading").textContent = tr("New poll in #{0}", to);
}
function createPoll() {
  if (!serverAdmin.canPost(channel))
    return notice(tr("Your role can't post in this channel."));
  const target = (pollDraft = { channel }),
    reply = replyKey,
    root = modal(tr("New poll in #{0}", channel)),
    form = el("form", null, "postForm");
  root.append(form);
  target.open = () => form.isConnected && $("modal").open;
  const label = (title, field, parent = form) => {
    const l = el("label", title);
    l.append(field);
    parent.append(l);
    return field;
  };
  const question = label(tr("Question"), el("input"));
  question.id = "pollQuestion";
  question.maxLength = 200;
  question.placeholder = tr("What do we play tonight?");
  form.append(el("h4", tr("Answers")));
  const list = el("div", null, "pollAnswers");
  form.append(list);
  const add = button(form, tr("Add an answer"), () => addRow().focus(), "plus");
  add.id = "pollAdd";
  const rows = () => [...list.querySelectorAll("input")];
  function number() {
    rows().forEach((f, i) => {
      f.placeholder = tr("Answer {0}", i + 1);
      f.setAttribute("aria-label", f.placeholder);
      f.nextSibling.hidden = rows().length <= 2;
    });
    add.hidden = rows().length >= 10;
  }
  function addRow() {
    const row = el("div"),
      field = el("input");
    field.maxLength = 80;
    row.append(field);
    list.append(row);
    const remove = button(
      row,
      "",
      () => {
        row.remove();
        number();
        rows().at(-1).focus();
      },
      "x",
    );
    remove.title = tr("Remove this answer");
    remove.setAttribute("aria-label", remove.title);
    field.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      const next = rows()[rows().indexOf(field) + 1];
      if (next) next.focus();
      else if (field.value.trim() && !add.hidden) addRow().focus();
    };
    number();
    return field;
  }
  addRow();
  addRow();
  const model = { many: false, anonymous: false };
  toggle(form, "many", tr("Allow several answers"), model);
  toggle(form, "anonymous", tr("Anonymous"), model);
  form.append(
    el(
      "small",
      tr(
        "Anonymous polls show only the numbers to everyone, you included. The hosting computer stores the votes so they can be changed.",
      ),
    ),
  );
  const ends = label(tr("Closes after"), el("select"));
  ends.id = "pollEnds";
  for (const [title, n] of [
    [tr("No time limit"), 0],
    [tr("5 minutes"), 300],
    [tr("1 hour"), 3600],
    [tr("8 hours"), 28800],
    [tr("1 day"), 86400],
    [tr("3 days"), 259200],
    [tr("1 week"), 604800],
  ])
    ends.add(new Option(title, n));
  const problem = el("small", null, "problem");
  problem.setAttribute("role", "alert");
  const go = el("button", tr("Post poll"), "primary");
  go.id = "pollCreate";
  icon(go, "send");
  form.append(problem, go);
  form.oninput = () => (problem.textContent = "");
  form.onsubmit = (e) => {
    e.preventDefault();
    const options = rows()
      .map((f) => f.value.trim())
      .filter(Boolean);
    problem.textContent = !question.value.trim()
      ? tr("Write a question first.")
      : options.length < 2
        ? tr("Add at least two answers.")
        : new Set(options).size < options.length
          ? tr("Two answers are the same.")
          : "";
    if (problem.textContent)
      return (question.value.trim() ? rows()[0] : question).focus();
    const id = crypto.randomUUID();
    submitForm(form, id, () => {
      if (replyKey === reply) clearReply();
      $("modal").close();
    });
    api.send({
      type: "poll",
      op: "create",
      id,
      channel: target.channel,
      question: question.value.trim(),
      options,
      ...model,
      seconds: Number(ends.value),
      reply,
    });
  };
  question.focus();
}

/* ---- The + menu ---- */
const moreMenu = (() => {
  const menu = el("div");
  menu.id = "moreMenu";
  menu.hidden = true;
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", tr("Add to the channel"));
  $("compose").append(menu);
  function close(focus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    $("more").setAttribute("aria-expanded", "false");
    if (focus) $("more").focus();
  }
  function open() {
    menu.replaceChildren();
    for (const [title, i, feature, fn] of [
      [tr("Create a poll"), "chart-bar", "polls", createPoll],
      [tr("Plan an event"), "calendar", "events", () => editEvent()],
    ]) {
      if (!hostHas(feature)) continue;
      const b = button(
        menu,
        title,
        () => {
          close();
          fn();
        },
        i,
      );
      b.setAttribute("role", "menuitem");
    }
    menu.hidden = false;
    $("more").setAttribute("aria-expanded", "true");
    menu.firstChild?.focus();
  }
  $("more").onclick = () => (menu.hidden ? open() : close());
  menu.onkeydown = (e) => {
    const items = [...menu.children],
      at = items.indexOf(document.activeElement),
      step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) items.at((at + step) % items.length).focus();
    else if (e.key === "Escape") close(true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  document.addEventListener("pointerdown", (e) => {
    if (!menu.contains(e.target) && !$("more").contains(e.target)) close();
  });
  menu.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !menu.contains(e.relatedTarget)) close();
  });
  return { close };
})();

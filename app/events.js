"use strict";
// Server events with reminders, and the hooks that voice messages, polls and events share.
let planned = null,
  eventTimer;
// Reminders already given, kept across reconnects.
const reminded = new Set(),
  myEventChanges = new Set();
const eventAnswers = [
  ["going", "Going"],
  ["maybe", "Maybe"],
  ["no", "Can't"],
];
const eventMinute = 60000,
  eventHour = 60 * eventMinute;
const eventClock = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
function eventDay(ms) {
  const midnight = (t) => new Date(t).setHours(0, 0, 0, 0),
    days = Math.round((midnight(ms) - midnight(hostNow())) / (24 * eventHour));
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return new Date(ms).toLocaleDateString([], {
    weekday: "short",
    ...(days > 1 && days < 7 ? {} : { day: "numeric", month: "short" }),
  });
}
const eventDate = (ms) => eventDay(ms) + " " + eventClock(ms);
// Fits beside the word Events.
const eventShort = (ms) =>
  eventDay(ms) === "Today"
    ? eventClock(ms)
    : ms - hostNow() < 6 * 24 * eventHour
      ? new Date(ms).toLocaleDateString([], { weekday: "short" }) +
        " " +
        eventClock(ms)
      : new Date(ms).toLocaleDateString([], { day: "numeric", month: "short" });
const eventFullDate = (ms) =>
  new Date(ms).toLocaleString([], {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
function eventLength(minutes) {
  if (minutes % 1440 === 0) return countOf(minutes / 1440, "day");
  if (minutes % 60 === 0) return countOf(minutes / 60, "hour");
  return minutes > 60 ? (minutes / 60).toFixed(1) + " hours" : minutes + " min";
}
function eventUntil(ms) {
  const n = Math.max(1, Math.round((ms - hostNow()) / eventMinute));
  if (n < 60) return "in " + countOf(n, "minute");
  if (n < 48 * 60) return "in " + countOf(Math.round(n / 60), "hour");
  return "in " + countOf(Math.round(n / 1440), "day");
}
function readEvent(e) {
  const text = (s, max) => (typeof s === "string" ? s.slice(0, max) : "");
  if (
    !e ||
    typeof e.id !== "string" ||
    typeof e.from !== "string" ||
    !text(e.title, 160) ||
    // The latest moment that a date can show.
    ![e.start, e.end].every((n) => Number.isFinite(n) && n > 0 && n < 8e15)
  )
    return [];
  return [
    {
      id: e.id,
      from: e.from,
      name: text(e.name, 64) || "Someone",
      title: text(e.title, 160),
      text: text(e.text, 2000),
      start: e.start,
      end: e.end,
      minutes: Number.isSafeInteger(e.minutes) && e.minutes > 0 ? e.minutes : 0,
      repeat: ["daily", "weekly"].includes(e.repeat) ? e.repeat : "none",
      zone: text(e.zone, 64),
      voice: text(e.voice, 64),
      answers: (Array.isArray(e.answers) ? e.answers : []).filter(
        (a) =>
          a &&
          typeof a.id === "string" &&
          eventAnswers.some(([key]) => key === a.answer),
      ),
    },
  ];
}
const myAnswer = (e) => e.answers.find((a) => a.id === me)?.answer;
const attending = (e) => ["going", "maybe"].includes(myAnswer(e));
const upcoming = () => (planned || []).filter((e) => e.end > hostNow());
function tellEvent(title, body, onClick = openEvents, card = false) {
  alertUser({ kind: "event", title, body, onClick, card });
}
function eventList(m) {
  setHostClock(m.now);
  const before = planned;
  planned = (Array.isArray(m.events) ? m.events : [])
    .slice(0, 100)
    .flatMap(readEvent)
    .sort((a, b) => a.start - b.start);
  if (before) compareEvents(before);
  // Changes that this member made need no message.
  if (before) myEventChanges.clear();
  if (postForm && planned.some((e) => e.id === postForm.id)) postForm.done();
  drawEvents();
  scheduleReminders();
}
function compareEvents(before) {
  const old = new Map(before.map((e) => [e.id, e]));
  for (const e of planned) {
    const was = old.get(e.id);
    old.delete(e.id);
    if (myEventChanges.has(e.id)) continue;
    if (!was) {
      if (e.from !== me) tellEvent("New event: " + e.title, eventDate(e.start));
    } else if (
      attending(e) &&
      e.start !== was.start &&
      // A repeat moving on is no news.
      was.end > hostNow()
    )
      tellEvent(e.title + " has a new time", eventDate(e.start));
  }
  for (const e of old.values())
    if (attending(e) && e.end > hostNow() && !myEventChanges.has(e.id))
      tellEvent("Event cancelled", e.title);
}

/* ---- Reminders ---- */
function scheduleReminders() {
  clearTimeout(eventTimer);
  if (!me || !planned) return;
  const now = hostNow(),
    // Wake up at midnight too, so that "Tomorrow" becomes "Today".
    wake = [new Date(now).setHours(24, 0, 0, 0)];
  for (const e of upcoming()) {
    wake.push(e.start, e.end);
    if (!attending(e)) continue;
    const key = e.id + "/" + e.start,
      soon = e.start - 10 * eventMinute;
    if (now >= e.start) {
      if (now < e.start + 10 * eventMinute && !reminded.has(key)) {
        reminded.add(key).add(key + "/soon");
        startEvent(e);
      }
    } else if (now >= soon) {
      if (!reminded.has(key + "/soon")) {
        reminded.add(key + "/soon");
        notifySound("call");
        tellEvent(
          e.title + " starts " + eventUntil(e.start),
          e.voice ? "Meet in " + e.voice : eventDate(e.start),
        );
      }
    } else wake.push(soon);
  }
  const next = Math.min(...wake.filter((t) => t > now));
  // Long timers drift while a computer sleeps, so look again every so often.
  eventTimer = setTimeout(
    () => {
      drawEvents();
      scheduleReminders();
    },
    Math.min(next - now + 250, 15 * eventMinute),
  );
  if (
    $("eventAlert") &&
    !upcoming().some((e) => e.id === $("eventAlert").event)
  )
    closeEventAlert();
}
const inEventVoice = (e) => !!mic && $("zone").value === e.voice;
function closeEventAlert() {
  $("eventAlert")?.remove();
  placeInvites();
}
function joinEvent(e) {
  closeEventAlert();
  if (!me || !meta.voice.includes(e.voice)) return openEvents();
  if ($("voice").disabled || inEventVoice(e)) return;
  if (!serverAdmin.canJoin(e.voice)) return serverAdmin.locked(e.voice);
  $("zone").value = e.voice;
  if (mic) $("zone").onchange();
  else joinVoice();
}
function startEvent(e) {
  closeEventAlert();
  const join = e.voice && !inEventVoice(e);
  notifySound("call");
  tellEvent(
    e.title + " is starting",
    e.voice ? "Meet in " + e.voice : "Now",
    join ? () => joinEvent(e) : openEvents,
    true,
  );
  const card = el("section");
  card.id = "eventAlert";
  card.event = e.id;
  card.setAttribute("role", "status");
  card.append(
    el("small", "STARTING NOW"),
    el("b", e.title),
    el("span", e.voice ? "Meet in " + e.voice : "From " + e.name),
  );
  const row = group(card, "eventButtons");
  if (join) {
    const b = button(row, "Join voice", () => joinEvent(e), "volume-2");
    b.className = "primary";
  }
  button(row, "Dismiss", closeEventAlert);
  cardRoot.prepend(card);
  placeInvites();
}

/* ---- Panel ---- */
function drawEvents() {
  const next = upcoming()[0];
  $("eventsNext").textContent = !next
    ? ""
    : next.start <= hostNow()
      ? "Now"
      : eventShort(next.start);
  $("events").title = next
    ? countOf(upcoming().length, "event") +
      " · Next: " +
      next.title +
      ", " +
      eventDate(next.start)
    : "No events planned";
  $("events").classList.toggle("running", !!next && next.start <= hostNow());
  if ($("eventCards") && $("modal").open) listEvents();
}
function openEvents() {
  if (!me || !hostHas("events")) return;
  const root = modal("Events");
  $("modal").className = "eventsDialog";
  dropCards("event");
  const list = el("div");
  list.id = "eventCards";
  root.append(list);
  if (roleOf(me) !== "Reader")
    button(root, "Plan an event", () => editEvent(), "plus").id = "eventNew";
  listEvents();
}
function listEvents() {
  const list = $("eventCards"),
    active = document.activeElement,
    focus = list.contains(active) && [
      active.closest(".eventCard")?.dataset.event,
      active.dataset.do,
    ],
    top = $("modal").scrollTop;
  list.replaceChildren();
  for (const e of upcoming()) list.append(eventCard(e));
  if (!list.children.length)
    list.append(
      el(
        "p",
        roleOf(me) === "Reader"
          ? "Nothing planned yet."
          : "Nothing planned yet. Pick a time and see who can make it.",
      ),
    );
  if (focus)
    [...list.children]
      .find((c) => c.dataset.event === focus[0])
      ?.querySelector('[data-do="' + focus[1] + '"]')
      ?.focus({ preventScroll: true });
  $("modal").scrollTop = top;
}
function eventRepeats(e) {
  if (e.repeat === "none") return "";
  let text = e.repeat === "daily" ? "Every day" : "Every week";
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (e.zone && e.zone !== here)
    try {
      const there = new Date(e.start).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: e.zone,
      });
      text +=
        " at " +
        there +
        " " +
        e.zone.split("/").pop().replace(/_/g, " ") +
        " time";
    } catch {}
  return text;
}
function eventCard(e) {
  const card = el("section", null, "eventCard"),
    running = e.start <= hostNow(),
    date = new Date(e.start),
    mine = myAnswer(e);
  card.dataset.event = e.id;
  card.classList.toggle("running", running);
  const badge = el("div", null, "eventDate");
  badge.setAttribute("aria-hidden", "true");
  badge.append(
    el("small", date.toLocaleDateString([], { month: "short" })),
    el("b", String(date.getDate())),
    el("small", date.toLocaleDateString([], { weekday: "short" })),
  );
  const body = el("div", null, "eventBody"),
    when = el(
      "span",
      running
        ? "Happening now · until " + eventClock(e.end)
        : eventDate(e.start) +
            (e.minutes ? " · " + eventLength(e.minutes) : "") +
            " · " +
            eventUntil(e.start),
      "eventWhen",
    );
  if (running && !e.minutes) when.textContent = "Happening now";
  when.title = eventFullDate(e.start);
  body.append(el("b", e.title, "eventTitle"), when);
  const facts = [
    eventRepeats(e),
    e.voice && "Meet in " + e.voice,
    "By " + e.name,
  ];
  body.append(el("small", facts.filter(Boolean).join(" · ")));
  if (e.text) body.append(el("p", e.text));
  const answers = el("div", null, "eventAnswers");
  answers.setAttribute("role", "group");
  answers.setAttribute("aria-label", "Your answer for " + e.title);
  for (const [key, title] of eventAnswers) {
    const n = e.answers.filter((a) => a.answer === key).length;
    const b = button(answers, title + (n ? " · " + n : ""), () =>
      api.send({
        type: "schedule",
        op: "answer",
        id: e.id,
        value: mine === key ? "" : key,
      }),
    );
    b.dataset.do = key;
    b.setAttribute("aria-pressed", String(mine === key));
  }
  body.append(answers);
  for (const [key, title] of eventAnswers) {
    const names = e.answers
      .filter((a) => a.answer === key)
      .map((a) => String(a.name || "Someone").slice(0, 32));
    if (names.length)
      body.append(el("small", title + ": " + names.join(", "), "eventNames"));
  }
  const tools = el("div", null, "eventTools");
  const tool = (title, key, fn, i) =>
    (button(tools, title, fn, i).dataset.do = key);
  if (running && e.voice && !inEventVoice(e))
    tool(
      "Join voice",
      "join",
      () => {
        $("modal").close();
        joinEvent(e);
      },
      "volume-2",
    );
  if ((e.from === me && roleOf(me) !== "Reader") || manager()) {
    tool("Edit", "edit", () => editEvent(e), "pencil");
    tool("Cancel event", "cancel", () => cancelEvent(e), "x");
  }
  if (tools.children.length) body.append(tools);
  card.append(badge, body);
  return card;
}
function cancelEvent(e) {
  const root = modal("Cancel this event?");
  root.append(
    el(
      "p",
      "“" +
        e.title +
        "” disappears for everyone" +
        (e.repeat === "none" ? "." : ", with all its repeats."),
    ),
  );
  button(
    root,
    "Cancel event",
    () => {
      myEventChanges.add(e.id);
      api.send({ type: "schedule", op: "cancel", id: e.id });
      openEvents();
    },
    "x",
  ).className = "danger";
  button(root, "Keep it", openEvents);
}
// Every change of this computer's clock in the next ten years. With it the host keeps
// repeats at the same local time, without a time zone database.
function clockShifts(from = Date.now()) {
  const at = (t) => -new Date(t).getTimezoneOffset() || 0,
    list = [[0, at(from)]];
  for (let t = from; t < from + 3660 * 24 * eventHour; t += 24 * eventHour) {
    if (at(t + 24 * eventHour) === at(t)) continue;
    let low = t,
      high = t + 24 * eventHour;
    while (high - low > 1000) {
      const mid = (low + high) / 2;
      if (at(mid) === at(low)) low = mid;
      else high = mid;
    }
    list.push([Math.round(high / eventMinute) * eventMinute, at(high)]);
  }
  return list.slice(0, 64);
}
const fieldTime = (ms) => {
  const d = new Date(ms),
    two = (n) => String(n).padStart(2, "0");
  return (
    d.getFullYear() +
    "-" +
    two(d.getMonth() + 1) +
    "-" +
    two(d.getDate()) +
    "T" +
    two(d.getHours()) +
    ":" +
    two(d.getMinutes())
  );
};
function editEvent(e) {
  if (!e && roleOf(me) === "Reader")
    return notice("Your role can't create events.");
  const root = modal(e ? "Edit event" : "Plan an event"),
    form = el("form", null, "postForm");
  $("modal").className = "eventsDialog";
  root.append(form);
  const label = (title, field, parent = form) => {
    const l = el("label", title);
    l.append(field);
    parent.append(l);
    return field;
  };
  const choices = (id, title, items, value, parent) => {
    const s = el("select");
    s.id = id;
    for (const [v, text] of items) s.add(new Option(text, v));
    s.value = String(value);
    return label(title, s, parent);
  };
  const title = label("Name", el("input"));
  title.id = "eventTitle";
  title.maxLength = 80;
  title.placeholder = "Raid night";
  title.value = e?.title || "";
  const pair = group(form),
    start = label("Starts · your local time", el("input"), pair);
  start.id = "eventStart";
  start.type = "datetime-local";
  start.required = true;
  let first = new Date(hostNow()).setHours(20, 0, 0, 0);
  if (first < hostNow() + eventHour)
    first = new Date(first + 24 * eventHour).setHours(20);
  const shown = fieldTime(e ? e.start : first);
  start.value = shown;
  start.max = fieldTime(hostNow() + 730 * 24 * eventHour);
  const lengths = [
    0, 30, 60, 90, 120, 180, 240, 360, 480, 720, 1440, 2880, 4320,
  ];
  if (e && !lengths.includes(e.minutes)) lengths.push(e.minutes);
  const minutes = choices(
      "eventMinutes",
      "Length",
      lengths.map((n) => [n, n ? eventLength(n) : "Not set"]),
      e?.minutes || 0,
      pair,
    ),
    more = group(form),
    repeat = choices(
      "eventRepeat",
      "Repeats",
      [
        ["none", "Never"],
        ["daily", "Every day"],
        ["weekly", "Every week"],
      ],
      e?.repeat || "none",
      more,
    ),
    rooms = meta.voice.filter((name) => serverAdmin.canJoin(name)),
    voice = choices(
      "eventVoice",
      "Meet in",
      [["", "No voice channel"], ...rooms.map((name) => [name, name])],
      e?.voice || "",
      more,
    );
  const text = label("Description · optional", el("textarea"));
  text.id = "eventText";
  text.rows = 3;
  text.maxLength = 1000;
  text.value = e?.text || "";
  const hint = el("small", null, "eventHint"),
    problem = el("small", null, "problem");
  problem.setAttribute("role", "alert");
  repeat.onchange = () =>
    (hint.textContent =
      repeat.value === "none"
        ? "Everyone sees the time in their own time zone. People who answer Going or Maybe get a reminder 10 minutes before and at the start."
        : "Keeps the same local time when clocks change. Going and Maybe answers stay for the next date, Can't answers are cleared.");
  repeat.onchange();
  const go = el("button", e ? "Save changes" : "Create event", "primary");
  go.id = "eventSave";
  icon(go, "check");
  form.append(hint, problem, go);
  form.oninput = () => (problem.textContent = "");
  button(form, "Back to events", openEvents);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const at = new Date(start.value).getTime(),
      moved = !e || start.value !== shown;
    problem.textContent = !title.value.trim()
      ? "Give the event a name."
      : !Number.isFinite(at)
        ? "Choose a date and time."
        : moved && at <= hostNow()
          ? "Choose a time in the future."
          : repeat.value === "daily" && Number(minutes.value) > 1440
            ? "An event has to end before it repeats."
            : "";
    if (problem.textContent) return;
    const m = {
      type: "schedule",
      op: e ? "edit" : "create",
      id: e?.id || crypto.randomUUID(),
      title: title.value.trim(),
      text: text.value.trim(),
      minutes: Number(minutes.value),
      repeat: repeat.value,
    };
    // Say only what changed, so nothing that this member cannot see gets lost.
    if (moved) m.start = at;
    if (voice.value !== (e?.voice || "")) m.voice = voice.value;
    if (!e || (e.from === me && (moved || repeat.value !== e.repeat))) {
      m.shifts = clockShifts();
      m.zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    }
    myEventChanges.add(m.id);
    submitForm(form, m.id, openEvents);
    api.send(m);
  };
  title.focus();
}
$("events").onclick = openEvents;

/* ---- Hooks ---- */
// Draws the content of a post that is more than text. True replaces the text.
function postExtras(text, m, view = mainView) {
  return drawVoice(text, m) || drawPoll(text, m, view);
}
function postsEvent(m) {
  if (m.type === "social") queueMicrotask(notePlayer.check);
  if (m.type === "post" && m.from === me && m.id === postForm?.id)
    postForm.done();
  if (m.type === "error" && postForm?.open()) {
    postForm.fail(String(m.message));
    return true;
  }
  if (m.type === "note") noteEvent(m);
  else if (m.type === "polls") pollEvent(m);
  else if (m.type === "events") eventList(m);
  else return false;
  return true;
}
function resetPosts() {
  noteRecorder.close();
  noteAudio.reset();
  notePlayer.reset();
  moreMenu.close();
  pollStates.clear();
  pollsAsked.clear();
  myEventChanges.clear();
  planned = null;
  postForm = null;
  clearTimeout(eventTimer);
  closeEventAlert();
  $("eventsNext").textContent = "";
  $("record").hidden = !hostHas("voice-notes");
  $("more").hidden = !hostHas("polls") && !hostHas("events");
  $("events").hidden = !hostHas("events");
}

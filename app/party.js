"use strict";
// Parties live only in host memory. Sounds play through a separate local
// output, so they never enter the voice mix.
const partyMode = (() => {
  const store = {
    partyVoice: localStorage.partyVoice !== "0",
    partyVolume: Math.min(100, Math.max(0, localStorage.partyVolume ?? 70)),
  };
  let list = null, // null until the host says it supports parties
    party = null,
    shown = false,
    unread = 0,
    wanted = null,
    // Switching parties closes the mic for a moment. It must come back muted.
    quiet = false,
    lost = null,
    feedAt,
    checkEnds = 0,
    checkResult,
    connecting = false,
    uploading = null,
    uploadTimer,
    lastPlay = 0;
  const seenLines = new Set();

  const put = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };
  const send = (action, data) => api.send({ type: "party", action, ...data });
  const nameOf = (id) =>
    member(id)?.name ||
    party?.names.get(id) ||
    (id === me ? tr("You") : tr("Someone"));
  const reader = () => roleOf(me) === "Reader";
  const boss = () => !!party && (party.leader === me || manager());
  const inPartyVoice = () => !!mic && !!party && $("zone").value === party.zone;
  function make(parent, tag, id, text, cls) {
    const e = el(tag, text, cls);
    if (id) e.id = id;
    parent.append(e);
    return e;
  }
  function press(parent, id, text, fn, i) {
    const b = button(parent, text, fn, i);
    if (id) b.id = id;
    return b;
  }
  function relabel(b, text, i) {
    if (b.dataset.shows === text) return;
    b.dataset.shows = text;
    b.textContent = text;
    icon(b, i);
  }
  // Update rows in place so frequent state changes keep focus and scrolling.
  function keyed(root, items, create, update) {
    const old = new Map([...root.children].map((n) => [n.partyKey, n])),
      rows = items.map((item) => {
        const row = old.get(item.id) || create(item);
        old.delete(item.id);
        row.partyKey = item.id;
        update(row, item);
        return row;
      });
    for (const row of old.values()) row.remove();
    rows.forEach((row, i) => {
      if (root.children[i] !== row)
        root.insertBefore(row, root.children[i] || null);
    });
  }
  function face(holder, id, name = nameOf(id)) {
    const u = member(id) || { name },
      old = holder.querySelector(":scope > .avatar");
    if (old?.partyName === u.name && old.partyPic === u.avatar) return;
    const pic = portrait(u);
    pic.partyName = u.name;
    pic.partyPic = u.avatar;
    if (old) old.replaceWith(pic);
    else holder.prepend(pic);
  }

  // Navigation
  const nav = el("section");
  nav.id = "partyNav";
  nav.hidden = true;
  $("people").after(nav);
  const navTitle = make(nav, "h4", "", tr("Parties"), "roomTitle");
  const rows = make(nav, "div", "parties");
  const micChoice = make(nav, "div", "partyMicChoice");
  const micToggle = toggle(
    micChoice,
    "partyJoinVoice",
    tr("Join with my mic"),
    {
      partyJoinVoice: store.partyVoice,
    },
  );
  micToggle.addEventListener("change", () => {
    store.partyVoice = micToggle.checked;
    saveVoice();
    drawList();
  });
  press(navTitle, "startParty", tr("Start party"), startDialog, "gamepad-2");
  function saveVoice() {
    localStorage.partyVoice = store.partyVoice ? "1" : "0";
    micToggle.checked = store.partyVoice;
  }
  function drawList() {
    nav.hidden = !list;
    if (!list) return rows.replaceChildren();
    $("startParty").hidden = reader();
    $("startParty").disabled = list.length >= 8;
    $("startParty").title =
      list.length >= 8 ? tr("This server already has 8 parties") : "";
    micChoice.hidden = !list.some((p) => p.id !== party?.id);
    keyed(
      rows,
      list,
      (p) => {
        const b = button(rows, "", () => enter(p.id), "gamepad-2");
        b.className = "partyRow";
        b.dataset.party = p.id;
        const info = make(b, "span", "", null, "partyInfo");
        info.append(
          el("b"),
          el("small", null, "partyNames"),
          el("small", null, "partyJoin"),
        );
        b.append(el("small", null, "partyCount"), el("span", null, "partyNew"));
        return b;
      },
      (b, p) => {
        const mine = p.id === party?.id,
          names = p.members.map(nameOf).join(", "),
          count = p.members.length;
        put(b.querySelector("b"), p.title);
        put(b.querySelector(".partyNames"), names || tr("Empty, closing soon"));
        put(b.querySelector(".partyCount"), String(count));
        const action = mine
          ? shown
            ? tr("You are here")
            : tr("Open")
          : !store.partyVoice
            ? tr("Join without mic")
            : prefs.joinMuted
              ? tr("Join voice, mic muted")
              : tr("Join with mic on");
        put(b.querySelector(".partyJoin"), action);
        const fresh = b.querySelector(".partyNew");
        fresh.hidden = !mine || !unread;
        put(fresh, unread > 99 ? "99+" : String(unread));
        b.classList.toggle("mine", mine);
        b.setAttribute("aria-current", String(mine && shown));
        b.title = names;
        b.setAttribute(
          "aria-label",
          `${p.title}, ${tr.count(count, "{0} member", "{0} members")}${names ? ": " + names : ""}. ${action}.` +
            (mine && unread ? " " + tr("{0} unread.", unread) : ""),
        );
      },
    );
  }
  function startDialog() {
    const c = modal(tr("Start a party")),
      title = el("input"),
      l = el("label", tr("Party name"));
    title.id = "partyTitle";
    title.maxLength = 40;
    title.placeholder = tr("Friday raid");
    l.append(title);
    c.append(
      el(
        "p",
        tr(
          "A temporary space for this server with its own voice, chat, ready check, game vote and sounds. Everything in it is gone when it closes.",
        ),
      ),
      l,
    );
    const voice = toggle(c, "partyVoice", tr("Join voice with my mic"), store);
    const hint = make(c, "small");
    const explain = () =>
      put(
        hint,
        !store.partyVoice
          ? tr("You can join voice later from the party.")
          : prefs.joinMuted
            ? tr("You join party voice with your mic muted.")
            : tr("Your microphone turns on when the party starts."),
      );
    voice.addEventListener("change", () => {
      saveVoice();
      explain();
      drawList();
    });
    explain();
    if (party) c.append(el("p", tr("You will leave {0} first.", party.title)));
    const go = press(
      c,
      "partyCreate",
      tr("Start party"),
      () => {
        const text = title.value.trim();
        const problem = !text
          ? tr("Enter a name for the party.")
          : list?.some((p) => p.title.toLowerCase() === text.toLowerCase())
            ? tr("A party with that name is already running.")
            : "";
        title.setCustomValidity(problem);
        if (problem) return title.reportValidity();
        wanted = { voice: store.partyVoice, show: true };
        send("start", { title: text });
        $("modal").close();
      },
      "gamepad-2",
    );
    go.className = "primary";
    title.oninput = () => title.setCustomValidity("");
    title.onkeydown = (e) => {
      if (e.key !== "Enter" || e.isComposing) return;
      // Closing returns focus to the opener, which this key would press again.
      e.preventDefault();
      go.click();
    };
    title.focus();
  }
  function endDialog() {
    if (!party) return;
    const { id, title } = party,
      c = modal(tr("End {0}?", title));
    c.append(
      el(
        "p",
        tr(
          "This closes the party for everyone. Its chat, votes and sounds are deleted.",
        ),
      ),
    );
    press(
      c,
      "partyEndNow",
      tr("End party for everyone"),
      () => {
        send("end", { party: id });
        $("modal").close();
      },
      "x",
    ).className = "danger";
    button(c, tr("Keep playing"), () => $("modal").close());
  }
  function enter(id) {
    if (party?.id === id) return show(true);
    const next = list.find((p) => p.id === id);
    if (!next) return;
    const join = () => {
      wanted = { voice: store.partyVoice, show: true };
      send("join", { id });
    };
    if (!party) return join();
    const c = modal(tr("Switch to {0}?", next.title));
    c.append(
      el(
        "p",
        tr(
          "You will leave {0}.{1}",
          party.title,
          party.members.length === 1
            ? tr(" It closes because nobody else is in it.")
            : "",
        ),
      ),
    );
    press(
      c,
      "partySwitch",
      store.partyVoice ? tr("Switch party and voice") : tr("Switch party"),
      () => {
        $("modal").close();
        join();
      },
      "arrow-right",
    ).className = "primary";
    button(c, tr("Stay here"), () => $("modal").close());
  }

  // Main view
  const area = $("feed").parentElement;
  const crumb = el("b", "Party");
  crumb.id = "partyCrumb";
  icon(crumb, "gamepad-2");
  $("channel").after(crumb);
  const view = el("section");
  view.id = "partyView";
  view.hidden = true;
  view.setAttribute("aria-label", "Party");
  $("feed").before(view);
  const top = make(view, "div", "partyTop"),
    heading = make(top, "h2", "partyName"),
    faces = make(top, "div", "partyFaces"),
    actions = make(top, "div", "partyActions");
  faces.setAttribute("role", "group");
  faces.setAttribute("aria-label", tr("Party members"));
  press(actions, "partyTalk", "", () => {
    if (inPartyVoice()) hangup();
    else talk();
  });
  press(
    actions,
    "partyLeave",
    tr("Leave party"),
    () => send("leave"),
    "log-out",
  );
  press(actions, "partyEnd", tr("End party"), endDialog, "x").title = tr(
    "Close this party for everyone",
  );
  const body = make(view, "div", "partyBody"),
    chat = make(body, "div", "partyTalkback"),
    side = make(body, "div", "partyCards");

  const log = make(chat, "div", "partyChat");
  log.setAttribute("role", "log");
  log.setAttribute("aria-label", tr("Party chat"));
  log.tabIndex = 0;
  // Stay on the newest line when a stream or a longer draft shrinks the chat.
  let newest = true;
  log.onscroll = () => {
    if (log.clientHeight)
      newest = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
  };
  new ResizeObserver(() => {
    if (newest) log.scrollTop = log.scrollHeight;
  }).observe(log);
  const empty = make(
    chat,
    "p",
    "partyEmpty",
    tr(
      "Say hello. This chat is only for the party and is gone when it closes.",
    ),
  );
  const form = make(chat, "form", "partyCompose"),
    text = make(form, "textarea", "partyText");
  text.rows = 1;
  text.maxLength = 2000;
  text.setAttribute("aria-label", tr("Message the party"));
  const sendLine = press(
    form,
    "partySend",
    "",
    () => form.requestSubmit(),
    "send",
  );
  sendLine.className = "primary";
  sendLine.title = tr("Send");
  sendLine.setAttribute("aria-label", tr("Send to party"));
  form.onsubmit = (e) => {
    e.preventDefault();
    const value = text.value.trim();
    if (!value || !party || reader()) return;
    send("say", { id: crypto.randomUUID(), text: value });
    text.value = "";
    text.focus();
  };
  text.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  };
  function addLine(m, history = false) {
    if (!party || seenLines.has(m.id)) return;
    seenLines.add(m.id);
    const follow = m.from === me || newest;
    const a = el("article"),
      d = el("div");
    a.partyFrom = m.from;
    a.partyName = m.name;
    d.append(
      el("b", m.name),
      el(
        "time",
        new Date(m.time).toLocaleTimeString(tr.locale, {
          hour: "2-digit",
          minute: "2-digit",
        }),
      ),
      emojiText(el("p"), m.text),
    );
    a.append(d);
    face(a, m.from, m.name);
    d.firstChild.style.color =
      a.firstElementChild.style.backgroundColor || "var(--aqua)";
    log.append(a);
    if (log.childElementCount > 200) log.firstElementChild.remove();
    empty.hidden = true;
    if (follow) log.scrollTop = log.scrollHeight;
    if (!history) messageSound(m, { id: party.id, shown });
    if (!shown && !history && m.from !== me) {
      unread++;
      drawList();
    }
  }

  function card(title) {
    const c = make(side, "section", "", null, "partyCard"),
      head = make(c, "div", "", null, "partyHead");
    head.append(el("h3", title));
    return [c, head];
  }
  // Ready check
  const [ready, readyHead] = card(tr("Ready check"));
  const clock = make(readyHead, "span", "partyClock");
  clock.setAttribute("role", "timer");
  const checkState = make(ready, "p", "partyCheckState");
  checkState.setAttribute("aria-live", "polite");
  const answers = make(ready, "ul", "partyAnswers"),
    readyRow = make(ready, "div", "", null, "partyRowOf");
  press(
    readyRow,
    "partyCheck",
    tr("Start ready check"),
    () => send("check"),
    "check",
  );
  press(
    readyRow,
    "partyReady",
    tr("Ready"),
    () => send("answer", { ready: true }),
    "check",
  );
  press(
    readyRow,
    "partyNotReady",
    tr("Not ready"),
    () => send("answer", { ready: false }),
    "x",
  );
  let clockTimer = 0;
  function tick() {
    const running = party?.check && !party.check.done;
    if (running) clockTimer ||= setInterval(tick, 250);
    else clockTimer = clearInterval(clockTimer) || 0;
    const left = Math.max(0, Math.ceil((checkEnds - performance.now()) / 1000));
    put(
      clock,
      running
        ? Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0")
        : "",
    );
    clock.classList.toggle("soon", !!running && left <= 10);
  }
  function drawCheck() {
    const c = party.check,
      running = !!c && !c.done,
      members = party.members,
      yes = members.filter((id) => c?.answers[id] === true).length;
    // People who join after a check finished were never asked, so keep the result.
    if (c?.done && checkResult?.id !== c.id) {
      const asked = checkResult?.running === c.id;
      const missing = members.filter(
        (id) => c.answers[id] !== true && (asked || id !== me),
      );
      checkResult = {
        id: c.id,
        members: new Set(missing.concat(Object.keys(c.answers))),
        text: missing.length
          ? tr("Time is up. Not ready: {0}", missing.map(nameOf).join(", "))
          : tr("Everyone is ready"),
        good: !missing.length,
      };
    } else if (running) checkResult = { running: c.id };
    put(
      checkState,
      running
        ? tr("{0} of {1} ready", yes, members.length)
        : c
          ? checkResult.text
          : tr("Ask everyone if they are ready to play."),
    );
    checkState.classList.toggle("good", !!c?.done && checkResult.good);
    ready.classList.toggle("asking", running && !(me in c.answers));
    keyed(
      answers,
      members.map((id) => ({ id })),
      () => {
        const li = el("li");
        li.append(el("span"), el("i"));
        return li;
      },
      (li, { id }) => {
        const answer = c?.answers[id],
          asked = running || (c && checkResult.members.has(id)),
          word = !asked
            ? ""
            : answer === true
              ? tr("Ready")
              : answer === false
                ? tr("Not ready")
                : running
                  ? tr("Waiting")
                  : tr("No answer");
        put(li.firstChild, nameOf(id));
        li.dataset.answer = word;
        li.lastChild.hidden = !word;
        li.lastChild.setAttribute("role", "img");
        li.lastChild.setAttribute("aria-label", word);
        li.title = nameOf(id) + (word ? " · " + word : "");
      },
    );
    const start = $("partyCheck"),
      yesButton = $("partyReady"),
      noButton = $("partyNotReady"),
      focused = document.activeElement;
    start.hidden = running;
    yesButton.hidden = noButton.hidden = !running;
    yesButton.setAttribute("aria-pressed", String(c?.answers[me] === true));
    noButton.setAttribute("aria-pressed", String(c?.answers[me] === false));
    if (running && focused === start) yesButton.focus();
    if (!running && [yesButton, noButton].includes(focused)) start.focus();
    tick();
  }

  // Game vote
  const [vote] = card(tr("Game vote"));
  const winner = make(vote, "p", "partyWinner");
  winner.setAttribute("aria-live", "polite");
  const games = make(vote, "div", "partyGames"),
    propose = make(vote, "form", "partyProposal"),
    game = make(propose, "input", "partyGame"),
    recent = make(propose, "datalist", "partyRecent"),
    voteRow = make(vote, "div", "", null, "partyRowOf");
  game.maxLength = 60;
  game.placeholder = tr("Add a game");
  game.setAttribute("aria-label", tr("Game to add to the vote"));
  game.setAttribute("list", recent.id);
  let played = [];
  try {
    const old = JSON.parse(localStorage.partyGames || "[]");
    if (Array.isArray(old))
      played = old.filter((x) => typeof x === "string").slice(0, 20);
  } catch {}
  const drawRecent = () =>
    recent.replaceChildren(
      ...played.map((name) => {
        const o = el("option");
        o.value = name;
        return o;
      }),
    );
  drawRecent();
  const addGame = press(
    propose,
    "partyPropose",
    tr("Add"),
    () => propose.requestSubmit(),
    "plus",
  );
  addGame.setAttribute("aria-label", tr("Add game"));
  propose.onsubmit = (e) => {
    e.preventDefault();
    const name = game.value.trim();
    if (!name || !party?.vote.open) return;
    const same = party.vote.games.find(
      (g) => g.name.toLowerCase() === name.toLowerCase(),
    );
    if (same) send("vote", { game: same.id, active: true });
    else if (party.vote.games.length >= 20)
      return notice(tr("The vote already has 20 games"));
    else send("propose", { name });
    played = [
      name,
      ...played.filter((x) => x.toLowerCase() !== name.toLowerCase()),
    ].slice(0, 20);
    localStorage.partyGames = JSON.stringify(played);
    drawRecent();
    game.value = "";
    game.focus();
  };
  press(voteRow, "partyPick", tr("Pick winner"), () => send("pick"), "check");
  press(
    voteRow,
    "partyRevote",
    tr("Vote again"),
    () => send("revote"),
    "refresh-cw",
  );
  function drawVote() {
    const v = party.vote,
      won = v.games.find((g) => g.id === v.winner),
      lead = boss();
    put(
      winner,
      won
        ? tr(
            "Winner: {0}{1}",
            won.name,
            v.tied ? tr(", picked at random from a tie") : "",
          )
        : !v.games.length
          ? reader()
            ? tr("No games to vote on yet.")
            : tr("Add games, then vote for every one you would play.")
          : lead
            ? tr("Vote for every game you would play.")
            : tr(
                "Vote for every game you would play. The leader picks when everyone is done.",
              ),
    );
    winner.classList.toggle("good", !!won);
    keyed(
      games,
      v.games,
      (g) => {
        const row = el("div", null, "partyGameRow");
        row.dataset.game = g.id;
        const b = button(row, "", () => {
          const now = party?.vote.games.find((x) => x.id === g.id);
          if (now && party.vote.open)
            send("vote", { game: g.id, active: !now.votes.includes(me) });
        });
        b.className = "partyVote";
        const info = make(b, "span", "", null, "partyInfo");
        info.append(el("b"), el("small"));
        b.append(el("small", null, "partyCount"));
        const x = button(row, "", () => send("drop", { game: g.id }), "x");
        x.className = "partyRemove";
        return row;
      },
      (row, g) => {
        const [b, x] = row.children,
          who = g.votes.map(nameOf).join(", ");
        put(b.querySelector("b"), g.name);
        put(b.querySelector("small"), who || tr("No votes yet"));
        put(b.querySelector(".partyCount"), String(g.votes.length));
        b.setAttribute("aria-pressed", String(g.votes.includes(me)));
        b.setAttribute("aria-disabled", String(!v.open));
        b.title = g.name + (who ? " · " + who : "");
        b.style.setProperty(
          "--share",
          (100 * g.votes.length) / Math.max(1, party.members.length) + "%",
        );
        row.classList.toggle("won", g === won);
        x.hidden = !v.open || !(lead || g.by === me);
        x.title = tr("Remove {0}", g.name);
        x.setAttribute("aria-label", x.title);
      },
    );
    propose.hidden = !v.open || reader();
    $("partyPick").hidden = !lead || !v.open || !v.games.length;
    $("partyPick").disabled = !v.games.some((g) => g.votes.length);
    $("partyRevote").hidden =
      !lead || (v.open && !v.games.some((g) => g.votes.length));
  }

  // Soundboard
  const [board] = card(tr("Party sounds"));
  const pads = make(board, "div", "partySounds"),
    soundState = make(board, "small", "partySoundState"),
    addRow = make(board, "div", "", null, "partyRowOf"),
    file = make(addRow, "input", "partySoundFile");
  file.type = "file";
  file.accept = "audio/*";
  file.hidden = true;
  press(addRow, "partyAddSound", tr("Add a file"), () => file.click(), "plus");
  press(
    addRow,
    "partyMySounds",
    tr("From my soundboard"),
    mySounds,
    "audio-lines",
  );
  slider(board, "partyVolume", tr("Volume for me"), 100, store, () => {
    localStorage.partyVolume = store.partyVolume;
    level();
  });
  file.onchange = () => {
    const f = file.files[0];
    if (f) addSound(f, f.name.replace(/\.[^.]+$/, ""));
    file.value = "";
  };
  const savedClips = () => [...clips].filter(([, b]) => b instanceof Blob);
  function mySounds() {
    const c = modal(tr("Add from my soundboard"));
    c.append(
      el(
        "p",
        tr(
          "Party members get a copy until the party closes. Up to 500 KB and 30 seconds each.",
        ),
      ),
    );
    const g = make(c, "div", "", null, "grid");
    for (const [name, blob] of savedClips())
      button(g, name, () => {
        $("modal").close();
        addSound(blob, name.replace(/\.[^.]+$/, ""));
      });
  }
  let ac,
    out,
    rest,
    fetching = null,
    fetchTimer,
    late = null;
  const sounds = new Map(),
    playing = new Map();
  function level() {
    if (out) out.gain.value = deaf ? 0 : store.partyVolume / 100;
  }
  $("deafen").addEventListener("click", level);
  async function output() {
    if (!ac) {
      ac = new AudioContext();
      out = ac.createGain();
      out.connect(ac.destination);
    }
    const now = ac;
    clearTimeout(rest);
    rest = setTimeout(() => now === ac && now.suspend(), 32000);
    await setOutput(now, prefs.output).catch(() => {});
    await now.resume();
    level();
    return now === ac ? now : null;
  }
  // Check the length before decoding, since a small file can hold hours of audio.
  async function decode(blob) {
    const probe = new Audio(),
      url = URL.createObjectURL(blob);
    try {
      const seconds = await new Promise((ok, no) => {
        probe.preload = "metadata";
        probe.onloadedmetadata = () => ok(probe.duration);
        probe.onerror = no;
        setTimeout(no, 5000);
        probe.src = url;
      });
      if (seconds > 30.5 && seconds !== Infinity)
        throw Error(tr("Sounds can be up to 30 seconds long."));
      if (!(seconds <= 30.5)) throw Error();
      const buffer = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(
        await blob.arrayBuffer(),
      );
      if (buffer.duration > 30.5)
        throw Error(tr("Sounds can be up to 30 seconds long."));
      return buffer;
    } catch (e) {
      throw Error(
        e?.message?.startsWith("Sounds")
          ? e.message
          : tr("Unable to open this audio file. Try WAV or MP3."),
      );
    } finally {
      probe.removeAttribute("src");
      URL.revokeObjectURL(url);
    }
  }
  function endUpload(message = "") {
    clearTimeout(uploadTimer);
    uploading = null;
    put(soundState, message);
    if (party) drawSounds();
  }
  async function addSound(blob, name) {
    if (!party || uploading) return;
    const home = party.id;
    if (blob.size > 512000)
      return put(
        soundState,
        tr("That sound is over 500 KB. Choose a smaller one."),
      );
    const clip = (uploading = crypto.randomUUID());
    put(soundState, tr("Adding…"));
    drawSounds();
    try {
      const buffer = await decode(blob);
      const data = await new Promise((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1));
        r.onerror = no;
        r.readAsDataURL(blob);
      });
      if (party?.id !== home || uploading !== clip) return;
      sounds.set(clip, buffer);
      const parts = Math.ceil(data.length / 90000);
      name =
        Array.from(name.replace(/\p{Cc}/gu, " ").trim())
          .slice(0, 40)
          .join("")
          .trim() || tr("Sound");
      for (let part = 0; part < parts; part++)
        send("clip", {
          id: clip,
          name,
          part,
          parts,
          data: data.slice(part * 90000, (part + 1) * 90000),
        });
      uploadTimer = setTimeout(
        () => endUpload(tr("The sound was not added. Try again.")),
        20000,
      );
    } catch (e) {
      if (uploading === clip)
        endUpload(e?.message || tr("Unable to open this audio file."));
    }
  }
  function fetchNext() {
    if (fetching || !party) return;
    const next = party.clips.find((c) => !sounds.has(c.id));
    if (!next) return;
    fetching = next.id;
    send("fetch", { clip: next.id });
    fetchTimer = setTimeout(() => {
      fetching = null;
      fetchNext();
    }, 15000);
  }
  async function received(m) {
    if (m.clip !== fetching || typeof m.data !== "string") return;
    clearTimeout(fetchTimer);
    const home = party?.id;
    let buffer = null;
    try {
      const bytes = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0));
      buffer = await decode(new Blob([bytes]));
    } catch {}
    if (party?.id !== home || fetching !== m.clip) return;
    fetching = null;
    if (party?.clips.some((c) => c.id === m.clip)) sounds.set(m.clip, buffer);
    drawSounds();
    if (late?.clip === m.clip) {
      if (performance.now() - late.time < 3000) playSound(late);
      late = null;
    }
    fetchNext();
  }
  async function playSound(m) {
    if (!party || m.party !== party.id) return;
    const built = /^fx:[0-5]$/.test(m.clip) && effects[Number(m.clip[3])],
      name = built ? built[0] : party.clips.find((c) => c.id === m.clip)?.name;
    if (!name) return;
    if (!uploading) put(soundState, tr("{0} played {1}", nameOf(m.from), name));
    if (deaf || !store.partyVolume) return;
    const buffer = sounds.get(m.clip);
    if (!built && !buffer) {
      if (!sounds.has(m.clip)) late = { time: performance.now(), ...m };
      return;
    }
    const home = party.id,
      now = await output().catch(() => null);
    if (!now || party?.id !== home) return;
    if (built) return effect(built[1], built[2], now, out);
    // A member's next clip replaces their last one instead of piling up.
    try {
      playing.get(m.from)?.stop();
    } catch {}
    const src = now.createBufferSource(),
      gain = now.createGain();
    gain.gain.value = 0.45;
    src.buffer = buffer;
    src.connect(gain).connect(out);
    playing.set(m.from, src);
    src.onended = () => {
      if (playing.get(m.from) === src) playing.delete(m.from);
    };
    src.start(0, 0, 30);
  }
  function drawSounds() {
    keyed(
      pads,
      effects.map(([name], i) => ({ id: "fx:" + i, name })).concat(party.clips),
      (c) => {
        const row = el("div", null, "partySound");
        const b = button(row, c.name, () => {
          if (performance.now() - lastPlay < 1000) return;
          lastPlay = performance.now();
          pads.classList.add("resting");
          setTimeout(() => pads.classList.remove("resting"), 1000);
          send("play", { clip: c.id });
        });
        b.dataset.clip = c.id;
        if (c.by) {
          icon(b, "music-2");
          const x = button(row, "", () => send("unclip", { clip: c.id }), "x");
          x.className = "partyRemove";
          x.title = tr("Remove {0}", c.name);
          x.setAttribute("aria-label", x.title);
        }
        return row;
      },
      (row, c) => {
        const [b, x] = row.children,
          broken = c.by && sounds.has(c.id) && !sounds.get(c.id);
        b.title =
          c.name +
          (c.by ? tr(" · Added by {0}", nameOf(c.by)) : "") +
          (broken ? tr(" · Unable to play on this device") : "");
        b.classList.toggle("loading", !!c.by && !sounds.has(c.id));
        if (x) x.hidden = !(boss() || c.by === me);
      },
    );
    addRow.hidden = reader();
    const full = party.clips.length >= 12;
    $("partyAddSound").disabled = $("partyMySounds").disabled =
      full || !!uploading;
    $("partyAddSound").title = full
      ? tr("The soundboard is full")
      : tr("Up to 500 KB and 30 seconds");
    $("partyMySounds").hidden = !savedClips().length;
  }

  // Streams
  const [streams] = card(tr("Streams"));
  const live = make(streams, "div", "partyStreams"),
    noStreams = make(
      streams,
      "p",
      "partyNoStreams",
      tr("Nobody is streaming."),
    ),
    shareRow = make(streams, "div", "", null, "partyRowOf");
  press(
    shareRow,
    "partyShare",
    tr("Share my screen"),
    () => $("share").click(),
    "monitor-up",
  );
  function drawStreams() {
    if (!party) return;
    const on = party.members.filter((id) =>
      id === me ? display : peers.get(id)?.sharing,
    );
    keyed(
      live,
      on.map((id) => ({ id })),
      ({ id }) => {
        const row = el("div", null, "partyStream"),
          info = el("span", null, "partyInfo");
        info.append(el("b"), el("small"));
        row.append(thumbnail(), info);
        if (id !== me)
          button(row, "", () => {
            const p = peers.get(id);
            p?.watch(!p.watching);
          });
        return row;
      },
      (row, { id }) => {
        const seen = peers.get(id)?.preview;
        setThumbnail(row.firstChild, seen?.image || "");
        put(
          row.querySelector("b"),
          id === me ? tr("You are sharing") : nameOf(id),
        );
        put(
          row.querySelector("small"),
          (id === me ? gameOf(activeProfile?.name || "") : seen?.game) ||
            tr("Sharing a screen"),
        );
        const b = row.querySelector("button");
        if (!b) return;
        const watching = !!peers.get(id).watching;
        relabel(
          b,
          watching ? tr("Stop") : tr("Watch"),
          watching ? "x" : "monitor-up",
        );
        b.setAttribute(
          "aria-label",
          watching
            ? tr("Stop watching {0}", nameOf(id))
            : tr("Watch {0}", nameOf(id)),
        );
      },
    );
    noStreams.hidden = !!on.length;
    // Live streams go first, where they can be seen without scrolling.
    if (on.length ? side.firstChild !== streams : side.firstChild === streams)
      if (on.length) side.prepend(streams);
      else reel.before(streams);
    shareRow.hidden = !!display;
  }

  // Highlight reel. The host lists clip IDs, and the clips stay with members.
  const [reel] = card(tr("Highlights"));
  const reelRows = make(reel, "div", "partyReel"),
    noReel = make(
      reel,
      "p",
      "partyNoReel",
      tr("Clips that members post during the party show up here."),
    ),
    reelRow = make(reel, "div", "", null, "partyRowOf");
  press(reelRow, "partyPlayReel", tr("Play all"), playReel, "monitor-up");
  press(
    reelRow,
    "partyAddClips",
    "",
    () => {
      for (const c of spareClips()) send("highlight", { id: c.id });
    },
    "plus",
  );
  const ownClips = new Set();
  const reelClips = () =>
    party.reel
      .map(
        ({ id, by }) => sharedClips.get(id)?.from === by && sharedClips.get(id),
      )
      .filter(Boolean);
  const spareClips = () =>
    [...sharedClips.values()].filter(
      (c) => c.from === me && !party.reel.some((x) => x.id === c.id),
    );
  function drawReel() {
    const list = reelClips(),
      spare = reader() ? 0 : spareClips().length;
    keyed(
      reelRows,
      list,
      (c) => {
        const row = el("div", null, "partyClip"),
          info = el("span", null, "partyInfo");
        row.dataset.highlight = c.id;
        info.append(el("b", nameOf(c.from)), el("small"));
        row.append(info);
        button(row, tr("Play"), () => openClip(c.id), "monitor-up");
        const x = button(row, "", () => send("unhighlight", { id: c.id }), "x");
        x.className = "partyRemove";
        x.title = tr("Remove from highlights");
        x.setAttribute("aria-label", x.title);
        return row;
      },
      (row, c) => {
        put(
          row.querySelector("small"),
          clipTime(c.seconds) + " · " + (c.game || tr("Shared screen")),
        );
        row.lastChild.hidden = !(boss() || c.from === me);
      },
    );
    noReel.hidden = !!list.length;
    $("partyPlayReel").hidden = list.length < 2;
    $("partyAddClips").hidden = !spare;
    relabel(
      $("partyAddClips"),
      tr.count(spare, "Add my posted clip", "Add my {0} posted clips"),
      "plus",
    );
  }
  function clipsMoved() {
    for (const id of ownClips)
      if (!sharedClips.has(id)) {
        ownClips.delete(id);
        if (party) send("unhighlight", { id });
      }
    for (const c of sharedClips.values()) {
      if (c.from !== me || ownClips.has(c.id)) continue;
      ownClips.add(c.id);
      if (party && !reader()) send("highlight", { id: c.id });
    }
    if (party) drawReel();
  }
  function playReel() {
    const queue = reelClips().map((c) => c.id),
      root = modal(tr("Highlights")),
      title = make(root, "p", "partyReelTitle"),
      stage = make(root, "div", "partyReelStage");
    let at = -1,
      turn = 0,
      view;
    const stop = () => {
      turn++;
      view?.release();
      view = null;
    };
    cleanup = stop;
    async function next() {
      stop();
      const now = turn,
        clip = sharedClips.get(queue[++at]);
      if (at >= queue.length) return $("modal").close();
      if (!clip) return next();
      put(
        title,
        tr(
          "{0} of {1} · {2} · Loading…",
          at + 1,
          queue.length,
          clipTitle(clip),
        ),
      );
      stage.replaceChildren();
      const blob = await fetchClip(clip.id).catch(() => null);
      if (now !== turn) return;
      if (!blob) return next();
      put(title, tr("{0} of {1} · {2}", at + 1, queue.length, clipTitle(clip)));
      view = clipVideo(stage, blob);
      view.v.muted = deaf;
      view.v.autoplay = true;
      view.v.onended = view.v.onerror = next;
    }
    press(root, "partyReelNext", tr("Next clip"), next, "arrow-right");
    next();
  }

  // Voice
  function drawVoice() {
    if (!party) return;
    const b = $("partyTalk"),
      joined = inPartyVoice(),
      busy = $("voice").disabled || connecting;
    relabel(
      b,
      busy
        ? tr("Joining voice…")
        : joined
          ? tr("Leave voice")
          : mic
            ? tr("Move voice here")
            : prefs.joinMuted
              ? tr("Join voice, muted")
              : tr("Join voice with mic"),
      joined ? "phone-off" : "mic",
    );
    b.setAttribute("aria-disabled", String(busy));
    b.classList.toggle("on", joined);
    b.title = joined
      ? tr("Turns off your microphone and stays in the party")
      : mic
        ? tr("Moves you out of {0}", $("zone").value)
        : prefs.joinMuted
          ? tr("Joins party voice with your mic muted")
          : tr("Turns on your microphone for this party");
  }
  const partyOption = () => $("zone").querySelector("[data-party]");
  async function talk() {
    if (connecting || !party) return;
    const home = party.id;
    connecting = true;
    drawVoice();
    try {
      // Let another room finish connecting before moving.
      while ($("voice").disabled) await new Promise((ok) => setTimeout(ok, 50));
      if (party?.id !== home) return;
      $("zone").value = party.zone;
      if (mic) $("zone").onchange();
      else await joinVoice(quiet);
    } finally {
      connecting = quiet = false;
      if (party?.id !== home) dropVoice();
      else if (!mic) $("zone").selectedIndex = 0;
      drawVoice();
      if (party && party.id !== home && wanted?.after === party.id) talk();
    }
  }
  // While voice is still connecting, keep the old option selected so the
  // microphone never opens in a different room.
  function dropVoice() {
    if (connecting) return;
    const option = [...$("zone").querySelectorAll("[data-party]")].find(
      (o) => o.dataset.party !== party?.id,
    );
    if (!option) return;
    if (mic && $("zone").value === option.value) {
      quiet = muted && !!(wanted?.voice || wanted?.after);
      hangup();
    }
    option.remove();
    if (me) roster();
  }

  // State
  function draw() {
    if (!party) return;
    put(heading, party.title);
    heading.title = party.title;
    keyed(
      faces,
      party.members.map((id) => ({ id })),
      ({ id }) => {
        const b = button(faces, "", () => openPerson(id));
        b.dataset.speaker = id;
        return b;
      },
      (b, { id }) => {
        const u = member(id),
          talking = !!u?.voice && u.zone === party.zone;
        face(b, id);
        b.classList.toggle("inVoice", talking);
        b.classList.toggle("leader", id === party.leader);
        b.title =
          nameOf(id) +
          (id === party.leader ? tr(" · Leader") : "") +
          (talking ? tr(" · In voice") : "");
        b.setAttribute("aria-label", b.title);
      },
    );
    $("partyEnd").hidden = !boss();
    text.disabled = sendLine.disabled = reader();
    text.placeholder = reader()
      ? tr("This role can read party chat.")
      : tr("Message the party");
    drawVoice();
    drawCheck();
    drawVote();
    drawSounds();
    drawStreams();
    drawReel();
  }
  function show(focus) {
    if (!party) return;
    if (!shown) {
      const feed = $("feed");
      feedAt =
        feed.scrollHeight - feed.scrollTop - feed.clientHeight < 45
          ? null
          : feed.scrollTop;
      shown = true;
      unread = 0;
      area.classList.add("partyOpen");
      view.hidden = false;
      log.scrollTop = log.scrollHeight;
      drawList();
    }
    if (focus && !reader()) text.focus();
  }
  function hide() {
    if (!shown) return;
    shown = false;
    view.hidden = true;
    area.classList.remove("partyOpen");
    $("feed").scrollTop = feedAt ?? $("feed").scrollHeight;
    drawList();
  }
  // Whether the party covers a channel that is about to change underneath it.
  function cover() {
    if (shown) feedAt = null;
    return shown;
  }
  function forget() {
    if (!party) return;
    const focused = view.contains(document.activeElement);
    party = null;
    unread = 0;
    checkResult = null;
    seenLines.clear();
    log.replaceChildren();
    newest = true;
    empty.hidden = false;
    text.value = game.value = "";
    for (const list of [faces, answers, games, pads, live, reelRows])
      list.replaceChildren();
    clearTimeout(fetchTimer);
    clearTimeout(uploadTimer);
    clearTimeout(rest);
    fetching = uploading = late = null;
    sounds.clear();
    playing.clear();
    put(soundState, "");
    ac?.close().catch(() => {});
    ac = out = null;
    dropVoice();
    hide();
    if (!me) return;
    if (posts.some((m) => m.channel === channel && pendingPosts.has(keyOf(m))))
      select(channel);
    else if (focused) $("message").focus();
  }
  function update(m) {
    if (!m.party) {
      const title = party?.title;
      forget();
      if (m.ended && title) notice(tr("{0} has ended", title));
      return drawList();
    }
    const fresh = m.party.id !== party?.id;
    if (fresh) forget();
    const before = party?.check,
      names = party?.names || new Map();
    party = { ...m.party, names };
    for (const id of party.members)
      if (member(id)) names.set(id, member(id).name);
    const c = party.check;
    if (c && !c.done) checkEnds = performance.now() + c.remaining;
    for (const id of sounds.keys())
      if (id !== uploading && !party.clips.some((x) => x.id === id))
        sounds.delete(id);
    if (uploading && party.clips.some((x) => x.id === uploading)) endUpload();
    if (fresh) {
      const option = new Option(party.title, party.zone);
      option.dataset.party = party.id;
      $("zone").append(option);
      // A reconnect loses my earlier clips, so take them off the list.
      for (const { id, by } of party.reel)
        if (by === me && !sharedClips.has(id)) send("unhighlight", { id });
      const intent = wanted;
      wanted = null;
      if (!intent?.voice) quiet = false;
      if (intent?.show) show(!$("modal").open);
      if (intent?.voice) {
        if (connecting) wanted = { after: party.id };
        else talk();
      }
    } else if (c && !c.done && c.id !== before?.id && c.by !== me) {
      notifySound("call", { from: c.by, party: party.id });
      if (!shown)
        notice(
          tr("{0} started a ready check in {1}", nameOf(c.by), party.title),
        );
    }
    draw();
    drawList();
    fetchNext();
  }
  function updateList(next) {
    const old = list;
    list = next;
    if (old) {
      for (const p of next)
        if (
          p.leader &&
          p.leader !== me &&
          p.id !== party?.id &&
          !old.some((x) => x.id === p.id)
        ) {
          notifySound("call", { from: p.leader, party: p.id });
          notice(tr("{0} started a party: {1}", nameOf(p.leader), p.title));
        }
    } else if (lost) {
      if (next.some((p) => p.id === lost.id)) {
        wanted = { voice: false, show: lost.show };
        send("join", { id: lost.id });
      }
      lost = null;
    }
    drawList();
  }
  // Runs after a dropped connection and after leaving. lastInvite is only
  // kept when the app is about to reconnect.
  function disconnected() {
    if (party && lastInvite) lost = { id: party.id, show: shown };
    if (!lastInvite) lost = null;
    wanted = list = null;
    quiet = false;
    forget();
    drawList();
  }
  api.listen((m) => {
    if (["closed", "denied", "kicked", "banned", "replaced"].includes(m.type))
      return disconnected();
    if (!me) return;
    if (m.type === "welcome") {
      list = wanted = null;
      forget();
      drawList();
    } else if (m.type === "parties") updateList(m.parties);
    else if (m.type === "party") update(m);
    else if (m.type === "party-history") {
      if (m.party === party?.id) for (const x of m.messages) addLine(x, true);
    } else if (m.type === "party-message") {
      if (m.party === party?.id) addLine(m.message);
    } else if (m.type === "party-clip") received(m);
    else if (m.type === "party-play") playSound(m);
    else if (m.type === "error") {
      if (uploading) endUpload(tr.said(m.message));
    } else if (m.type === "users" || m.type === "social") {
      drawList();
      if (!party) return;
      for (const id of party.members)
        if (member(id)) party.names.set(id, member(id).name);
      draw();
      for (const a of log.children) face(a, a.partyFrom, a.partyName);
    }
  });
  new MutationObserver(() => {
    if ($("room").hidden) disconnected();
  }).observe($("room"), { attributeFilter: ["hidden"] });
  new MutationObserver(drawVoice).observe($("voice"), {
    attributeFilter: ["hidden", "disabled"],
  });
  const media = new MutationObserver(drawStreams);
  for (const id of ["live", "streams"])
    media.observe($(id), { childList: true });
  window.addEventListener("sugar:streams", drawStreams);
  window.addEventListener("sugar:clips", clipsMoved);
  // Settings can change the mic wording. Cancelling a reconnect also ends it.
  $("modal").addEventListener("close", () => {
    if (!lastInvite) lost = null;
    drawList();
    drawVoice();
    if (party) drawSounds();
  });

  // These lead back to the text channel, so bring it into view first.
  for (const name of ["jump", "insertMention"]) {
    const run = window[name];
    window[name] = (...args) => {
      if (shown) {
        hide();
        for (const m of posts)
          if (m.channel === channel) pendingPosts.delete(keyOf(m));
        tabs();
      }
      return run(...args);
    };
  }
  // The open channel is covered by the party, so count its new posts as unread.
  const addPost = add;
  window.add = (m) => {
    const known = seen.has(keyOf(m));
    addPost(m);
    if (!shown || known || !seen.has(keyOf(m))) return;
    if (m.channel !== channel || m.from === me) return;
    pendingPosts.add(keyOf(m));
    tabs();
  };
  return { hide, cover };
})();

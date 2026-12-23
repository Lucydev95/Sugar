"use strict";
// Shares the name of a recognised game and the song in Spotify, if switched on.
const activityPrefs = { game: false, song: false, hidden: [] };
try {
  const saved = JSON.parse(localStorage.sugarActivity || "{}");
  activityPrefs.game = saved.game === true;
  activityPrefs.song = saved.song === true;
  if (Array.isArray(saved.hidden))
    activityPrefs.hidden = saved.hidden.filter((n) => typeof n === "string");
} catch {}
const gameEvery = 30000;
// Games seen in the last checks, with the time they were first seen.
const gamesOpen = new Map();
let gameTick,
  songOn = false,
  mySong = null,
  // How far this clock is ahead of the host's.
  clockAhead = 0,
  activitySent = "",
  activityMine = "",
  activityTimer,
  activityMinute;

const activityLive = () =>
  !!me && hostHas("presence") && myPresence() !== "invisible";
const shownGames = () =>
  [...gamesOpen.keys()].filter((n) => !activityPrefs.hidden.includes(n));
const myGame = () => (activityPrefs.game && shownGames()[0]) || "";

/* what I share */
function activityWelcome(m) {
  clockAhead = Number.isFinite(m.now) ? Date.now() - m.now : 0;
  activitySent = "";
}
function activityReset() {
  activitySent = "";
  activityPublish();
}
function activitySync() {
  const live = activityLive(),
    game = live && activityPrefs.game,
    song = live && activityPrefs.song;
  if (game && !gameTick) {
    gameTick = setInterval(findMyGame, gameEvery);
    findMyGame();
  } else if (!game && gameTick) {
    clearInterval(gameTick);
    gameTick = null;
    // Keep the times for a short disconnect, but not once this is off.
    if (!activityPrefs.game) gamesOpen.clear();
  }
  if (song !== songOn) {
    songOn = song;
    if (!song) mySong = null;
    api.songWatch(song).catch(() => {});
  }
  activityPublish();
}
async function findMyGame() {
  if (cannotDetect) return;
  // Go Live already looks for games while nothing is shared.
  const list = liveGames.length
    ? liveGames.map((g) => g.name)
    : ((await api.windowTitles().catch(() => null)) || []).map((w) =>
        gameName(w.name),
      );
  if (!gameTick) return;
  const now = Date.now();
  // A reconnect keeps the time played. A new session later on does not.
  for (const [name, g] of gamesOpen)
    if (now - g.seen > 300000) gamesOpen.delete(name);
  for (const name of list)
    if (name)
      gamesOpen.set(name, {
        since: gamesOpen.get(name)?.since || now,
        seen: now,
      });
  // A loading screen can hide a game from one check.
  for (const [name, g] of gamesOpen)
    if (now - g.seen > gameEvery * 1.5) gamesOpen.delete(name);
  activityPublish();
}
api.onSong((song) => {
  mySong = songOn && song ? songOf(song) : null;
  activityPublish();
});
// At most one message every two seconds, always ending with the latest state.
function activityPublish() {
  activityStatus?.();
  // Others playing the same game are highlighted.
  if (activityMine !== myGame()) {
    activityMine = myGame();
    activityRows();
  }
  if (activityTimer || !activityLive()) return;
  const game = myGame(),
    song = activityPrefs.song ? mySong : null,
    key = game || song ? JSON.stringify([game, song]) : "";
  if (key === activitySent) return;
  activitySent = key;
  api.send({
    type: "activity",
    ...(game && {
      game,
      elapsed: Math.floor((Date.now() - gamesOpen.get(game).since) / 1000),
    }),
    ...(song && { song }),
  });
  activityTimer = setTimeout(() => {
    activityTimer = null;
    activityPublish();
  }, 2000);
}

/* what others share. The host checks it too, but it may be any version. */
const shortText = (v, max) =>
  typeof v === "string" && v.trim() && [...v].length <= max ? v.trim() : "";
function songOf(s) {
  const title = shortText(s?.title, 120);
  if (!title) return null;
  const track = /^[A-Za-z0-9]{22}$/.test(s.track) ? s.track : "";
  return { title, artist: shortText(s.artist, 120), track };
}
function activityOf(id) {
  const a = member(id)?.activity;
  if (!a || typeof a !== "object") return { game: "", song: null };
  return {
    game: shortText(a.game, 60),
    since: Number.isFinite(a.since)
      ? Math.min(Date.now(), a.since + clockAhead)
      : 0,
    song: songOf(a.song),
  };
}
function playedFor(since) {
  const m = Math.floor((Date.now() - since) / 60000);
  if (!since || m < 1) return tr("just started");
  return m < 60
    ? tr("{0} min", m)
    : tr("{0} h {1} min", Math.floor(m / 60), m % 60);
}
const songText = (s) => (s.artist ? s.artist + " – " : "") + s.title;
const sameGame = (id, game) => id !== me && !!game && game === myGame();
const streamOf = (id) => {
  const p = peers.get(id);
  return p?.sharing && !p.watching ? p : null;
};
function watchButton(root, id, name) {
  const b = button(root, tr("Watch"), (e) => {
    e.stopPropagation();
    $("modal").close();
    peers.get(id)?.watch(true);
  });
  b.className = "activityWatch";
  b.setAttribute("aria-label", tr("Watch {0}'s stream", name));
  // The row around it opens the profile on Enter.
  b.onkeydown = (e) => e.stopPropagation();
  return b;
}
function activityLine(row, id) {
  const { game, since, song } = activityOf(id),
    who = row.querySelector(".who"),
    stream = streamOf(id),
    old = row.querySelector(".activity"),
    key = JSON.stringify([game, since, song, !!stream, sameGame(id, game)]);
  if (old?.dataset.key === key) return;
  const focused = old?.contains(document.activeElement);
  old?.remove();
  if (!who || (!game && !song && !stream)) return;
  const line = el("div", null, "activity");
  line.dataset.key = key;
  const more = el("div", null, "activityMore");
  if (game || song) {
    const text = el("span", null, "activityText");
    line.append(text);
    if (game) {
      const time = el("span", playedFor(since), "activityTime");
      time.dataset.since = since;
      text.textContent = tr("Playing {0}", game);
      more.append(time);
      text.title = tr(
        "Playing {0}{1}",
        game,
        sameGame(id, game) ? tr(", the same game as you") : "",
      );
      line.classList.toggle("same", sameGame(id, game));
    } else {
      text.textContent = tr("Listening to {0}", songText(song));
      text.title = text.textContent;
    }
    icon(text, game ? "gamepad-2" : "music-2");
    if (game && song) {
      const note = el("span", null, "activityNote");
      icon(note, "music-2");
      note.title = tr("Listening to {0}", songText(song));
      note.setAttribute("role", "img");
      note.setAttribute("aria-label", note.title);
      more.append(note);
    }
  }
  const watch = stream && watchButton(more, id, member(id).name);
  if (more.firstChild) line.append(more);
  who.append(line);
  if (focused) (watch || row).focus();
}
function activityCards(root, id) {
  const { game, since, song } = activityOf(id),
    u = member(id),
    stream = streamOf(id);
  function box(title, text, i) {
    const s = el("section", null, "activityCard"),
      info = el("div");
    icon(s, i);
    info.append(el("small", title), el("b", text));
    s.append(info);
    root.append(s);
    return { s, info };
  }
  if (game || stream) {
    const { s, info } = box(
      game ? tr("Playing") : tr("Sharing a screen"),
      game || tr("Live now"),
      game ? "gamepad-2" : "monitor-up",
    );
    if (game) {
      const time = el("span", playedFor(since), "activityTime"),
        more = el("small");
      time.dataset.since = since;
      more.append(time, sameGame(id, game) ? tr(" · same game as you") : "");
      info.append(more);
    }
    if (stream) watchButton(s, id, u.name);
    // Playing the same game is a good reason to talk.
    const zone = u.zone || "Lounge";
    if (
      sameGame(id, game) &&
      u.voice &&
      !sameZone(u) &&
      meta.voice.includes(zone) &&
      serverAdmin.canJoin(zone)
    )
      button(s, tr("Join {0}", zone), () => {
        $("modal").close();
        [...$("people").querySelectorAll(".voiceRoom")]
          .find((b) => b.dataset.room === zone)
          ?.click();
      });
  }
  if (song) {
    const { s, info } = box(tr("Listening to"), song.title, "music-2");
    if (song.artist) info.append(el("small", song.artist));
    button(s, tr("Open in Spotify"), () =>
      api
        .openSong(song)
        .catch(() =>
          notice(tr("Spotify could not be opened. Is it installed?")),
        ),
    );
  }
}
// Only runs while someone shares a game, and only touches the minutes.
function activityClock() {
  const any = users.some((u) => activityOf(u.id).game);
  if (any === !!activityMinute) return;
  clearInterval(activityMinute);
  activityMinute = any
    ? setInterval(() => {
        if (!me) return activityClock();
        for (const t of document.querySelectorAll(".activityTime")) {
          const text = playedFor(Number(t.dataset.since));
          if (t.offsetParent && t.textContent !== text) t.textContent = text;
        }
      }, 60000)
    : null;
}
function activityRows() {
  for (const row of $("members").querySelectorAll(".person"))
    activityLine(row, row.dataset.speaker);
}
window.addEventListener("sugar:streams", activityRows);

/* switches in the status dialog */
let activityStatus = null;
function activityFields(root, able) {
  const save = () => {
    localStorage.sugarActivity = JSON.stringify(activityPrefs);
    activitySync();
  };
  const box = el("div", null, "activityFields");
  root.append(el("h4", tr("Your activity")), box);
  const change = (id, title, key) =>
    toggle(box, id, title, { [id]: activityPrefs[key] }).addEventListener(
      "change",
      (e) => {
        activityPrefs[key] = e.target.checked;
        save();
      },
    );
  change("shareGame", tr("Show the game I'm playing"), "game");
  box.append(
    el(
      "small",
      tr(
        "Everyone on the server sees the name of a game Sugar recognizes and how long it has been open. Other window titles are never sent.",
      ),
    ),
  );
  const now = el("div", null, "activityNow");
  box.append(now);
  change("shareSong", tr("Show the song I'm listening to"), "song");
  box.append(
    el(
      "small",
      tr(
        "Everyone on the server sees the artist and title while the Spotify app on this computer is playing. Sugar reads them on this device, without your Spotify account.",
      ),
    ),
  );
  const heard = el("div", null, "activityNow");
  box.append(heard);
  if (!able) {
    box.append(
      el(
        "small",
        tr("The host of this server needs a newer Sugar to show these."),
      ),
    );
  }
  let drawn;
  const hide = (name, on) => {
    activityPrefs.hidden = activityPrefs.hidden.filter((n) => n !== name);
    if (on) activityPrefs.hidden.push(name);
    save();
  };
  activityStatus = () => {
    if (!box.isConnected || !$("modal").open) return (activityStatus = null);
    const games = [...gamesOpen.keys()],
      song = activityPrefs.song && mySong ? songText(mySong) : "",
      key = JSON.stringify([games, activityPrefs, song, cannotDetect]);
    if (key === drawn) return;
    drawn = key;
    heard.replaceChildren(...(song ? [el("span", tr("Now: {0}", song))] : []));
    now.replaceChildren();
    if (!activityPrefs.game) return;
    if (cannotDetect)
      now.append(
        el(
          "small",
          tr("Sugar can't recognize games on Wayland. Use an X11 session."),
        ),
      );
    for (const name of games)
      if (!activityPrefs.hidden.includes(name)) {
        const row = el("div");
        row.append(
          el(
            "span",
            name === myGame() ? tr("Now: {0}", name) : tr("Open: {0}", name),
          ),
        );
        button(row, tr("Never show"), () => hide(name, true)).setAttribute(
          "aria-label",
          tr("Never show {0}", name),
        );
        now.append(row);
      }
    for (const name of activityPrefs.hidden) {
      const row = el("div");
      row.append(el("span", tr("Hidden: {0}", name)));
      button(row, tr("Allow"), () => hide(name, false)).setAttribute(
        "aria-label",
        tr("Allow {0}", name),
      );
      now.append(row);
    }
    const pick = el("select");
    pick.id = "hideGame";
    pick.setAttribute("aria-label", tr("Hide another game"));
    pick.add(new Option(tr("Hide another game…"), ""));
    for (const name of [
      ...new Set([...gameNames, ...Object.values(wholeTitles)]),
    ].sort(presenceOrder.compare))
      if (!activityPrefs.hidden.includes(name) && name !== "Orbit Run")
        pick.add(new Option(name, name));
    pick.onchange = () => pick.value && hide(pick.value, true);
    now.append(pick);
  };
  activityStatus();
}

"use strict";
// Presence parts that need the operating system: idle time, the Spotify app and links to it.
const path = require("node:path"),
  { createHash } = require("node:crypto"),
  run = require("node:util").promisify(require("node:child_process").execFile);
const idleAfter = 600,
  songEvery = 15000,
  states = ["online", "idle", "dnd", "invisible"];

// The saved state for this server, so the first message can already carry it.
function greeting(book, identity) {
  const id = createHash("sha256").update(identity).digest("hex").slice(0, 32);
  const state = book && Object.hasOwn(book, id) ? book[id] : "online";
  return states.includes(state) ? state : "online";
}

const plain = (v) =>
  typeof v === "string"
    ? [...v.replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, " ")]
        .slice(0, 120)
        .join("")
        .trim()
    : "";
const song = (title, artist, track) =>
  plain(title)
    ? { title: plain(title), artist: plain(artist), track: track || "" }
    : null;
// One JSON line per property: the playback state, then the track.
function parsePlayer(text) {
  const [state, info] = text
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).data);
  if (state !== "Playing") return null;
  const get = (key) => info?.[key]?.data,
    id = String(get("mpris:trackid") || "");
  if (/[/:]ad[/:]/.test(id)) return null;
  const artists = get("xesam:artist");
  return song(
    get("xesam:title"),
    Array.isArray(artists) ? artists.filter(Boolean).join(", ") : "",
    /[/:]track[/:]([A-Za-z0-9]{22})$/.exec(id)?.[1],
  );
}
// Spotify names its window "Artist - Track" while playing, and after itself otherwise.
function parseTitle(title) {
  const at = typeof title === "string" ? title.indexOf(" - ") : -1;
  return at > 0 ? song(title.slice(at + 3), title.slice(0, at)) : null;
}
// Asking a closed Spotify for its song would open it.
const askSpotify = `(() => {
  const app = Application("com.spotify.client");
  if (!app.running() || app.playerState() !== "playing") return "null";
  const track = app.currentTrack;
  return JSON.stringify([track.name(), track.artist(), track.id()]);
})()`;
function parseMac(text) {
  const [title, artist, id] = JSON.parse(text) || [];
  if (/:ad:/.test(id)) return null;
  return song(title, artist, /:track:([A-Za-z0-9]{22})$/.exec(id)?.[1]);
}
const options = { timeout: 3000, maxBuffer: 262144, windowsHide: true };
async function readSong() {
  try {
    if (process.platform === "win32") {
      const core = path.join(__dirname, "rally-core.exe");
      const { stdout } = await run(core, ["--song"], options);
      return parseTitle(JSON.parse(stdout).title);
    }
    if (process.platform === "darwin") {
      const { stdout } = await run(
        "/usr/bin/osascript",
        ["-l", "JavaScript", "-e", askSpotify],
        // The first time, macOS asks the person if Sugar may do this.
        { ...options, timeout: 60000 },
      );
      return parseMac(stdout);
    }
    const { stdout } = await run(
      "busctl",
      [
        "--user",
        "--auto-start=no",
        "--json=short",
        "get-property",
        "org.mpris.MediaPlayer2.spotify",
        "/org/mpris/MediaPlayer2",
        "org.mpris.MediaPlayer2.Player",
        "PlaybackStatus",
        "Metadata",
      ],
      options,
    );
    return parsePlayer(stdout);
  } catch {
    // Spotify is closed, or was not found.
    return null;
  }
}
// Only ever builds a link to one track or a search. Everything else is refused.
function spotifyLink({ title, artist, track } = {}) {
  const words = [artist, title]
    .map(plain)
    .filter(Boolean)
    .join(" ")
    .toWellFormed();
  const link =
    typeof track === "string" && /^[A-Za-z0-9]{22}$/.test(track)
      ? "spotify:track:" + track
      : "spotify:search:" +
        encodeURIComponent(words).replace(
          /[!'()*]/g,
          (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
        );
  if (!/^spotify:(track:[A-Za-z0-9]{22}|search:[\w.~%-]{1,3000})$/.test(link))
    throw Error("Not a song");
  return link;
}

function install(handle, win, { powerMonitor, shell }) {
  const send = (key, value) => {
    if (!win.isDestroyed() && !win.webContents?.isDestroyed())
      win.webContents?.send(key, value);
  };
  let idleTimer,
    watching = false,
    away = false;
  // Locked and asleep can overlap, so each one ends on its own.
  const gone = new Set();
  function checkIdle() {
    clearTimeout(idleTimer);
    if (!watching) return;
    let seconds = 0;
    try {
      seconds = powerMonitor.getSystemIdleTime();
    } catch {}
    const next = gone.size > 0 || seconds >= idleAfter;
    if (next !== away) send("away", (away = next));
    // Nothing can change before the ten minutes are over.
    const wait = away ? 5 : Math.max(5, idleAfter - seconds);
    if (!gone.size) idleTimer = setTimeout(checkIdle, wait * 1000);
  }
  for (const [start, end] of [
    ["lock-screen", "unlock-screen"],
    ["suspend", "resume"],
  ]) {
    powerMonitor.on(start, () => {
      gone.add(start);
      checkIdle();
    });
    powerMonitor.on(end, () => {
      gone.delete(start);
      checkIdle();
    });
  }
  handle("idleWatch", (on) => {
    if (on === watching) return;
    watching = on === true;
    away = false;
    checkIdle();
  });

  let songTimer, playing;
  async function checkSong(turn) {
    const next = await readSong();
    if (turn !== songTimer) return;
    const text = JSON.stringify(next);
    if (text === playing) return;
    playing = text;
    send("song", next);
  }
  function watchSong(on) {
    if (on === !!songTimer) return;
    clearInterval(songTimer);
    songTimer = playing = undefined;
    if (!on) return;
    const turn = (songTimer = setInterval(() => checkSong(turn), songEvery));
    checkSong(turn);
  }
  handle("songWatch", (on) => watchSong(on === true));
  handle("openSong", (input) => shell.openExternal(spotifyLink(input)));
  // A reloaded page asks again for what it needs.
  win.webContents.on("did-start-loading", () => {
    watching = false;
    clearTimeout(idleTimer);
    watchSong(false);
  });
}
module.exports = {
  install,
  greeting,
  parsePlayer,
  parseMac,
  parseTitle,
  spotifyLink,
};

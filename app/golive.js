"use strict";
// Longer names first when one starts with another. Titles that are common
// words are left out, or listed in wholeTitles.
const gameNames = [
  "Orbit Run",
  "Counter-Strike 2",
  "Counter-Strike",
  "VALORANT",
  "Warframe",
  "Apex Legends",
  "Minecraft",
  "Fortnite",
  "Overwatch",
  "League of Legends",
  "Rocket League",
  "Roblox",
  "Dota 2",
  "Baldur's Gate 3",
  "Baldur's Gate",
  "Elden Ring Nightreign",
  "Elden Ring",
  "Cyberpunk 2077",
  "Grand Theft Auto V",
  "Grand Theft Auto",
  "PUBG",
  "Helldivers 2",
  "Helldivers",
  "Call of Duty",
  "World of Warcraft",
  "Battlefield 2042",
  "Battlefield 6",
  "Battlefield",
  "Terraria",
  "Path of Exile 2",
  "Path of Exile",
  "Rainbow Six Siege",
  "Rainbow Six",
  "Red Dead Redemption 2",
  "Red Dead Redemption",
  "7 Days to Die",
  "Arma 3",
  "Arma Reforger",
  "Black Myth: Wukong",
  "Dark Souls III",
  "DayZ",
  "Dead by Daylight",
  "Deep Rock Galactic",
  "Destiny 2",
  "Diablo IV",
  "Diablo III",
  "Doom Eternal",
  "Escape from Tarkov",
  "Euro Truck Simulator 2",
  "Factorio",
  "Fallout 4",
  "Fallout 76",
  "Final Fantasy XIV",
  "Forza Horizon 5",
  "Forza Horizon 4",
  "Garry's Mod",
  "Genshin Impact",
  "Geometry Dash",
  "Guild Wars 2",
  "Hades II",
  "Halo Infinite",
  "Hogwarts Legacy",
  "Hollow Knight: Silksong",
  "Hollow Knight",
  "Honkai: Star Rail",
  "Left 4 Dead 2",
  "Lethal Company",
  "Marvel Rivals",
  "Monster Hunter Wilds",
  "Monster Hunter: World",
  "No Man's Sky",
  "Old School RuneScape",
  "Palworld",
  "Phasmophobia",
  "RuneScape",
  "Sea of Thieves",
  "Skyrim",
  "Stardew Valley",
  "Subnautica",
  "Team Fortress 2",
  "The Witcher 3",
  "Valheim",
  "War Thunder",
  "World of Tanks",
  "World of Warships",
];
const wholeTitles = { rust: "Rust", "the finals": "THE FINALS" };
const gameAliases = {
  cs2: "Counter-Strike 2",
  "gta v": "Grand Theft Auto V",
  gta5: "Grand Theft Auto V",
  escapefromtarkov: "Escape from Tarkov",
};
const gamePatterns = [
  ...gameNames.map((name) => [name, name]),
  ...Object.entries(gameAliases),
].map(([text, name]) => [
  new RegExp("^" + text.replace(/[^a-z0-9]+/gi, "\\W{1,3}") + "(?!\\w)", "i"),
  name,
]);
const notGames = [
  /(^|\s[-–—|]\s)(personal - )?(google chrome|chromium|mozilla firefox|firefox|microsoft edge|brave|opera|vivaldi|safari|discord|slack|visual studio( code)?|vscodium|notepad(\+\+)?|(file )?explorer|dolphin|files|vlc media player|mpv|youtube|twitch|obs)( private browsing| \(private browsing\)|\s*\|.*)?$/i,
  /\b(launcher|installer|setup|updater|wiki|guide|roblox studio|crash report(er)?)\b/i,
  /\.[a-z]\w{0,4}$/i,
];
function gameName(title) {
  if (typeof title !== "string" || title.length > 300) return "";
  const clean = title
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff™®©]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (notGames.some((r) => r.test(clean))) return "";
  const name = clean.replace(/^(tom clancy|sid meier|marvel)['’]s /i, "");
  return (
    wholeTitles[name.toLowerCase()] ||
    gamePatterns.find(([r]) => r.test(name))?.[1] ||
    ""
  );
}

let liveGames = [],
  gameTimer,
  gameScan = 0,
  goingLive = false,
  // Listing windows on Wayland opens the system picker, so never poll there.
  cannotDetect = false,
  gamesChanged = 0;
function goLiveState() {
  const active = !!me && !display;
  $("goLive").hidden = !active;
  if (active && !gameTimer && !cannotDetect) {
    gameTimer = setInterval(() => tucked || findGames(), 10000);
    findGames();
  } else if (!active && gameTimer) {
    clearInterval(gameTimer);
    gameTimer = null;
    gameScan++;
    liveGames = [];
  }
  drawGoLive();
}
async function findGames() {
  const scan = ++gameScan;
  const list = await api.windowTitles().catch(() => []);
  if (scan !== gameScan) return;
  if (!list) {
    cannotDetect = true;
    clearInterval(gameTimer);
    gameTimer = null;
  }
  const next = (list || [])
    .map((w) => ({ id: w.id, title: w.name, name: gameName(w.name) }))
    .filter((g) => g.name);
  const same = (a) => JSON.stringify(a.map((g) => [g.id, g.name]));
  if (same(next) !== same(liveGames)) gamesChanged = performance.now();
  liveGames = next;
  drawGoLive();
}
// A Mac can share the sound of one app since macOS 14.2.
const wantsGameSound = () => prefs.goLiveAudio && (!api.mac || api.sharesSound);
function goLiveHint(name) {
  const preview = prefs.sharePreviews
    ? tr(" Members see a small preview before they join.")
    : "";
  if (!wantsGameSound())
    return tr("Shares the {0} window without sound.{1}", name, preview);
  return tr(
    "Shares the {0} window{1} No other apps are heard.{2}",
    name,
    api.sharesSound
      ? tr(" and its own sound.")
      : tr(" and its own sound when Sugar can match it."),
    preview,
  );
}
function drawGoLive() {
  const b = $("goLive"),
    n = liveGames.length;
  const text =
    n === 1
      ? tr("Go Live · {0}", liveGames[0].name)
      : n
        ? tr("Go Live · {0} games", n)
        : tr("Go Live");
  if (b.textContent !== text) {
    b.replaceChildren(el("span", text));
    icon(b, "radio");
  }
  b.classList.toggle("detected", n > 0);
  b.disabled = goingLive;
  b.title =
    n === 1
      ? goLiveHint(liveGames[0].name)
      : n
        ? tr("Choose which game to share.")
        : tr("Choose a game or window to share.");
}
function chooseGame() {
  const c = modal(tr("Go Live")),
    names = liveGames.map((g) => g.name);
  c.append(el("p", tr("Choose a game. Everyone on this server can watch.")));
  for (const g of liveGames) {
    const b = button(
      c,
      g.name,
      () => {
        $("modal").close();
        return goLive(g);
      },
      "gamepad-2",
    );
    b.className = "gameChoice";
    b.title = goLiveHint(g.name);
    if (names.filter((x) => x === g.name).length > 1)
      b.append(el("small", g.title));
  }
  c.append(
    el(
      "small",
      prefs.goLiveAudio
        ? tr(
            "Includes the game's own sound when available. Change this in Settings, under Screen sharing.",
          )
        : tr(
            "Shares video only. Change this in Settings, under Screen sharing.",
          ),
    ),
  );
}
function goLiveDraft(sound) {
  const draft = { ...prefs, shareAudio: sound };
  return typeof streamProfile === "function" ? streamProfile(draft) : draft;
}
// The sound helper can stop before the share is up. Don't publish a dead track.
function dropDeadSound() {
  if (appAudio || !display) return;
  for (const t of display.getAudioTracks()) {
    display.removeTrack(t);
    t.stop();
  }
  updateMedia();
}
async function goLive(game) {
  if (!me || display || goingLive) return;
  const session = me,
    wanted = wantsGameSound();
  goingLive = true;
  drawGoLive();
  const pick = async (sound) => {
    const w = await api
      .pickWindow({ id: game.id, game: game.name, sound })
      .catch(() => null);
    // Window ids get reused, so check the title again too.
    return w && gameName(w.name) === game.name ? w : null;
  };
  const stopped = () => me !== session || !!display;
  try {
    let source = await pick(wanted);
    if (stopped()) return;
    if (!source) {
      notice(tr("{0} is no longer open. Looking for games again.", game.name));
      return;
    }
    const sound = source.sound;
    let live = await startShare(source, goLiveDraft(sound));
    if (!live && sound && !stopped()) {
      source = await pick(false);
      if (source && !stopped())
        live = await startShare(source, goLiveDraft(""));
      if (live) notice(tr("Live with video only. Game sound is unavailable."));
    } else if (live && sound) dropDeadSound();
    else if (live && wanted)
      notice(tr("Live with video only. Could not match this game's sound."));
  } finally {
    goingLive = false;
    drawGoLive();
    if (me && !display && !cannotDetect) findGames();
  }
}
$("goLive").onclick = () => {
  if (!me || display || goingLive) return;
  if (!liveGames.length) return openPicker("window");
  // The label may have changed just as the user pressed the button.
  if (liveGames.length > 1 || performance.now() - gamesChanged < 500)
    return chooseGame();
  return goLive(liveGames[0]);
};
$("goLive").onpointerenter = drawGoLive;
window.addEventListener("focus", () => {
  if (gameTimer && !goingLive) findGames();
});

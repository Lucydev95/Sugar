const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const { matchSound } = require("./app/gaming-main");
const node = { classList: { toggle() {} }, replaceChildren() {} };
const env = vm.createContext({
  tr: require("./app/lang"),
  $: () => node,
  window: { addEventListener() {} },
});
vm.runInContext(fs.readFileSync("app/golive.js", "utf8"), env);
const name = (title) => env.gameName(title);
for (const [title, expected] of [
  ["Orbit Run", "Orbit Run"],
  ["Counter-Strike 2", "Counter-Strike 2"],
  ["CS2", "Counter-Strike 2"],
  ["Counter-Strike: Global Offensive", "Counter-Strike"],
  ["VALORANT  ", "VALORANT"],
  ["Minecraft* 1.21.4 - Multiplayer (3rd-party Server)", "Minecraft"],
  ["Minecraft 1.20.1", "Minecraft"],
  ["ELDEN RING™", "Elden Ring"],
  ["Baldur’s Gate 3 (1920x1080) (Vulkan) - (6 + 6 WT)", "Baldur's Gate 3"],
  ["Tom Clancy's Rainbow Six® Siege", "Rainbow Six Siege"],
  ["PUBG: BATTLEGROUNDS", "PUBG"],
  ["HELLDIVERS™ 2", "Helldivers 2"],
  ["League of Legends (TM) Client", "League of Legends"],
  ["Call of Duty®", "Call of Duty"],
  ["EscapeFromTarkov", "Escape from Tarkov"],
  ["Rust", "Rust"],
  ["THE FINALS  ", "THE FINALS"],
])
  assert.equal(name(title), expected, title);
for (const title of [
  "",
  null,
  undefined,
  {},
  "x".repeat(400),
  "-Sugar-",
  "Minecraft - Google Chrome",
  "Minecraft Wiki — Mozilla Firefox",
  "Minecraft — Mozilla Firefox (Private Browsing)",
  "Fortnite - Twitch and 2 more pages - Personal - Microsoft\u200b Edge",
  "#minecraft | Friends - Discord",
  "Minecraft | Friends - Discord",
  "minecraft.js - mods - Visual Studio Code",
  "Minecraft - File Explorer",
  "Minecraft Launcher",
  "Roblox Studio",
  "Overwatch.mp4",
  "Rust Programming Language",
  "The finals schedule",
  "Notes about Counter-Strike 2",
  "Minecrafting",
  "Trust",
])
  assert.equal(name(title), "", String(title).slice(0, 60));

const parents = { 510: 500, 500: 400, 400: 1, 900: 400 };
const parent = (p) => parents[p] || 0;
const sound = (id, app, pid, paused = false) => ({ id, app, pid, paused });
const other = sound("9", "Orbit Run", 900);
const find = (apps, pid, names = ["Orbit Run", "Orbit Run"]) =>
  matchSound(apps, pid, names, parent)?.id;
assert.equal(find([other, sound("1", "java", 500)], 500), "1");
assert.equal(find([other, sound("2", "java", 510)], 500), "2");
assert.equal(find([other], 500), undefined, "Another process, same name");
assert.equal(find([sound("3", "Steam", 400)], 500), undefined, "Parent app");
assert.equal(
  find([sound("4", "java", 500, true), sound("5", "java", 500)], 500),
  "5",
);
assert.equal(find([sound("6", "orbit-run.exe", 0)], 0), "6");
assert.equal(find([sound("7", "Orbit Run Radio", 0)], 0), undefined);
assert.equal(find([sound("7", "Firefox", 0)], 0), undefined);
assert.equal(find([sound("7", "♪", 0)], 0, ["♫"]), undefined);
assert.equal(find([other, sound("8", "Orbit Run", 500)], 0), undefined);
assert.equal(find([], 500), undefined);
console.log("Game names and game sound matching passed");

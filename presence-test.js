"use strict";
// Presence and activity against the real core: what others may and may not learn.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawn } = require("node:child_process"),
  { createHash, randomBytes, randomUUID } = require("node:crypto"),
  { createInterface } = require("node:readline");
const { connect } = require("./app/room");
const {
  greeting,
  parsePlayer,
  parseTitle,
  parseMac,
  spotifyLink,
} = require("./app/presence-main");
const core = path.resolve(
  process.env.CORE ||
    path.join(
      __dirname,
      "app",
      process.platform === "win32" ? "rally-core.exe" : "rally-core",
    ),
);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-presence-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const identity = () => randomBytes(32).toString("hex"),
  uidOf = (key) => createHash("sha256").update(key).digest("hex").slice(0, 32);
let child;
function start() {
  child = spawn(core, [], { cwd: root });
  child.stderr.on("data", (d) => console.error(String(d)));
  child.stdin.write(JSON.stringify({ title: "Quiet", port: 47957 }) + "\n");
  return new Promise((ok) =>
    createInterface({ input: child.stdout }).once("line", (l) => {
      const { port, pin, secret, owner } = JSON.parse(l);
      ok({ link: `sugar://127.0.0.1:${port}/${pin}/${secret}`, owner });
    }),
  );
}
async function open(host, name, { key = identity(), presence, owner } = {}) {
  const all = [],
    waiting = new Set();
  const c = {
    id: uidOf(key),
    key,
    all,
    seen: 0,
    // Waits for a message that arrived after the last mark.
    take(type, match = () => true) {
      const find = () =>
        all.slice(c.seen).find((m) => m.type === type && match(m));
      return new Promise((ok, no) => {
        const check = () => {
          const m = find();
          if (!m) return;
          waiting.delete(check);
          clearTimeout(limit);
          ok(m);
        };
        const limit = setTimeout(() => {
          waiting.delete(check);
          no(Error(name + " is missing " + type));
        }, 7000);
        waiting.add(check);
        check();
      });
    },
    mark: () => (c.seen = all.length),
    fresh: () => all.slice(c.seen),
  };
  const receive = (m) => {
    all.push(m);
    for (const check of [...waiting]) check();
  };
  const socket = connect(
    host.link,
    name,
    receive,
    () => receive({ type: "closed" }),
    owner && host.owner,
    key,
    undefined,
    presence,
  );
  Object.assign(c, socket);
  c.welcome = await c.take("welcome");
  await c.take("users");
  return c;
}
const has = (id) => (m) => m.users.some((u) => u.id === id);
const lacks = (id) => (m) => !has(id)(m);
const say = async (c, text) => {
  const id = randomUUID();
  c.send({ type: "chat", id, channel: "general", text, direct: [] });
  await c.take("post", (m) => m.id === id);
  return id;
};
// Every member's client may keep only what this list proves about a hidden one.
function silent(c, id, what) {
  for (const m of c.fresh())
    assert.doesNotMatch(JSON.stringify(m), new RegExp(id), what + " " + m.type);
}
(async () => {
  // Parts that need no server
  assert.equal(greeting({ [uidOf("a")]: "invisible" }, "a"), "invisible");
  assert.equal(greeting({ [uidOf("a")]: "bogus" }, "a"), "online");
  assert.equal(greeting(undefined, "a"), "online");
  const played = "4PTG3Z6ehGkBFwjybzWkR8";
  assert.deepEqual(
    parseMac(
      JSON.stringify(["One More Time", "Daft Punk", "spotify:track:" + played]),
    ),
    { title: "One More Time", artist: "Daft Punk", track: played },
  );
  assert.equal(parseMac("null\n"), null);
  assert.equal(parseMac('["Buy now","","spotify:ad:1"]'), null);
  assert.deepEqual(parseTitle("Daft Punk - One More Time - Live"), {
    artist: "Daft Punk",
    title: "One More Time - Live",
    track: "",
  });
  for (const t of ["Spotify Premium", "Spotify", "", null, " - x"])
    assert.equal(parseTitle(t), null);
  const player = (state, meta) =>
    JSON.stringify({ type: "s", data: state }) +
    "\n" +
    JSON.stringify({ type: "a{sv}", data: meta });
  const track = "4uLU6hMCjMI75M1A2tKUQC",
    tune = {
      "mpris:trackid": { type: "s", data: "/com/spotify/track/" + track },
      "xesam:title": { type: "s", data: "Line\nbreak\u202e" },
      "xesam:artist": { type: "as", data: ["One", "Two"] },
    };
  assert.deepEqual(parsePlayer(player("Playing", tune)), {
    title: "Line break",
    artist: "One, Two",
    track,
  });
  assert.equal(parsePlayer(player("Paused", tune)), null);
  tune["mpris:trackid"].data = "/com/spotify/ad/1";
  assert.equal(parsePlayer(player("Playing", tune)), null);
  assert.equal(spotifyLink({ title: "x", track }), "spotify:track:" + track);
  const hostile = spotifyLink({
    artist: "a' $(id) `x`",
    title: "https://evil.example/?a=b&c \ud800",
    track: "../../etc",
  });
  assert.match(hostile, /^spotify:search:[\w.~%-]+$/);
  assert.throws(() => spotifyLink({ title: "" }));
  assert.throws(() => spotifyLink({ title: { toString: () => "x" } }));
  console.log("Saved states, player parsing and link building passed");

  const h = await start();
  const owner = await open(h, "Owner", { owner: true }),
    ann = await open(h, "Ann");
  assert(ann.welcome.features.includes("presence"));
  assert(Math.abs(ann.welcome.now - Date.now()) < 5000);

  // Hidden from the first message on
  owner.mark();
  ann.mark();
  const ghost = await open(h, "Ghost", { presence: "invisible" });
  assert.equal(
    ghost.all
      .find((m) => m.type === "users")
      .users.find((u) => u.id === ghost.id).presence,
    "invisible",
  );
  assert(has(ann.id)(ghost.all.find((m) => m.type === "users")));
  ghost.send({ type: "profile", status: "boo", avatar: "", banner: "" });
  ghost.send({ type: "activity", game: "Factorio", elapsed: 5 });
  ghost.send({ type: "voice", active: false });
  ghost.send({ type: "voice", active: true, zone: "Lounge" });
  await ghost.take("error", (m) => /joining voice/.test(m.message));
  ghost.send({ type: "party", action: "start", title: "Boo" });
  await ghost.take("error", (m) => /party/.test(m.message));
  for (const to of [ann.id, owner.id]) {
    ghost.send({ type: "signal", to, data: { ice: 1 } });
    ghost.send({ type: "media", to, packet: "AAAA" });
  }
  ann.send({ type: "signal", to: ghost.id, data: { ice: 1 } });
  ann.send({ type: "media", to: ghost.id, packet: "AAAA" });
  await wait(1500);
  silent(owner, ghost.id, "Joining hidden");
  silent(ann, ghost.id, "Joining hidden");
  // Not even a repeated list, which would show that something happened.
  assert.deepEqual(ann.fresh(), []);
  assert(!ghost.all.some((m) => ["signal", "media"].includes(m.type)));

  // Posts arrive under the real name and change nothing else
  const id = randomUUID();
  ghost.send({ type: "chat", id, channel: "general", text: "hi", direct: [] });
  assert.equal((await ann.take("post", (m) => m.id === id)).name, "Ghost");
  ann.send({ type: "react", from: ghost.id, id, value: "🔥" });
  await ghost.take("social");
  await wait(300);
  assert(!ann.fresh().some((m) => ["users", "presence"].includes(m.type)));

  // Only the owner and moderators are told
  owner.send({ type: "admin" });
  const listed = (await owner.take("admin")).members;
  assert.equal(listed.find((m) => m.id === ghost.id).invisible, true);
  assert.equal(listed.find((m) => m.id === ann.id).invisible, false);
  ann.send({ type: "admin" });
  await ann.take("error");
  assert(!ann.all.some((m) => m.type === "admin"));
  console.log("Hidden joins, blocked relays, posts and moderator view passed");

  // A quick visible and hidden change, in voice and in a party
  for (const c of [owner, ann, ghost]) c.mark();
  ghost.send({ type: "presence", state: "dnd" });
  const back = await ann.take("users", has(ghost.id));
  const shown = back.users.find((u) => u.id === ghost.id);
  assert.equal(shown.presence, "dnd");
  assert.equal(shown.status, "boo");
  assert(!shown.activity);
  ghost.send({ type: "party", action: "start", title: "Raid" });
  const { party } = await ghost.take("party", (m) => m.party);
  ann.send({ type: "party", action: "join", id: party.id });
  await ann.take("party", (m) => m.party?.members.length === 2);
  ghost.send({ type: "voice", active: true, zone: party.zone });
  await ann.take("users", (m) =>
    m.users.some((u) => u.id === ghost.id && u.voice),
  );
  ann.mark();
  ghost.mark();
  ghost.send({ type: "presence", state: "invisible" });
  await ann.take("users", lacks(ghost.id));
  await ann.take("party", (m) => m.party?.members.join() === ann.id);
  const parties = await ann.take("parties");
  assert(!JSON.stringify(parties).includes(ghost.id));
  const mine = await ghost.take(
    "users",
    (m) =>
      has(ann.id)(m) &&
      m.users.some((u) => u.id === ghost.id && u.presence === "invisible"),
  );
  const self = mine.users.find((u) => u.id === ghost.id);
  assert.equal(self.voice, false);
  await ghost.take("party", (m) => m.party === null);
  // Coming back at once waits, so the list cannot be repeated without limit.
  await wait(3200);
  for (let i = 0; i < 20; i++) {
    ghost.send({ type: "presence", state: "online" });
    ghost.send({ type: "presence", state: "invisible" });
  }
  ann.mark();
  ghost.send({ type: "presence", state: "idle" });
  await wait(1200);
  const lists = ann.fresh().filter((m) => m.type === "users");
  assert.deepEqual(lists.map(has(ghost.id)), [true, false]);
  ann.mark();
  await ann.take("users", (m) =>
    m.users.some((u) => u.id === ghost.id && u.presence === "idle"),
  );
  console.log("Leaving voice and parties, returning and flood limits passed");

  // Hiding also ends a wait to come back
  ghost.send({ type: "presence", state: "invisible" });
  await ann.take("users", lacks(ghost.id));
  ghost.send({ type: "presence", state: "online" });
  ghost.send({ type: "presence", state: "invisible" });
  await wait(300);
  ann.mark();
  await wait(4000);
  assert(!ann.fresh().some((m) => m.type === "users"));

  // A new connection replaces an invisible one, and an invisible one leaves
  const again = await open(h, "Ghost", {
    key: ghost.key,
    presence: "invisible",
  });
  await ghost.take("replaced");
  again.close();
  await wait(500);
  assert.deepEqual(ann.fresh(), []);
  // A visible member who reconnects invisibly looks like someone who left
  const bob = await open(h, "Bob");
  await ann.take("users", has(bob.id));
  ann.mark();
  const hidden = await open(h, "Bob", { key: bob.key, presence: "invisible" });
  await ann.take("users", lacks(bob.id));
  await wait(300);
  assert(!ann.fresh().some((m) => m.type === "users" && has(bob.id)(m)));
  ann.mark();
  owner.send({ type: "kick", key: hidden.id });
  await hidden.take("kicked");
  await wait(300);
  silent(ann, hidden.id, "Kicking");
  console.log("Replaced, leaving and kicked hidden members passed");

  // Activity: checked, trimmed, sent at most once a second and without artwork
  const old = await open(h, "Old", { presence: null }),
    art =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABA" +
      "A".repeat(40000);
  ann.send({ type: "profile", status: "", avatar: art, banner: "" });
  for (const c of [owner, old])
    await c.take("users", (m) => m.users.some((u) => u.avatar === art));
  for (const c of [owner, old]) c.mark();
  const activity = (m) => ann.send({ type: "activity", ...m });
  activity({ game: "Hades II", elapsed: 120, song: { title: "Song", track } });
  const first = await owner.take("presence", (m) => m.id === ann.id);
  assert.equal(first.activity.game, "Hades II");
  assert(Math.abs(Date.now() - 120000 - first.activity.since) < 5000);
  assert.deepEqual(first.activity.song, { title: "Song", track });
  assert(JSON.stringify(first).length < 400);
  owner.mark();
  for (let i = 0; i < 30; i++)
    activity({ game: "Hades II", song: { title: "Song " + i, artist: "Me" } });
  const last = await owner.take(
    "presence",
    (m) => m.activity.song?.title === "Song 29",
  );
  assert.equal(last.activity.since, first.activity.since);
  assert(owner.fresh().filter((m) => m.type === "presence").length <= 2);
  for (const bad of [
    { game: "x".repeat(61), song: { title: "y".repeat(121) } },
    { game: { a: 1 }, song: "text" },
    { game: "a\u202eb", song: { title: "a\nb" }, elapsed: -4 },
    { game: "", song: null, elapsed: 1e30 },
  ]) {
    activity({ game: "Terraria" });
    await owner.take("presence", (m) => m.activity.game === "Terraria");
    owner.mark();
    activity(bad);
    const m = await owner.take("presence", (m) => m.id === ann.id);
    assert.deepEqual(m.activity, {}, JSON.stringify(bad));
    owner.mark();
  }
  activity({ game: "Terraria", song: { title: "T", artist: 5, track: "x y" } });
  const kept = await owner.take("presence", (m) => m.activity.game);
  assert.deepEqual(kept.activity.song, { title: "T" });
  owner.mark();
  for (const state of ["away", 5, null, "ONLINE"])
    ann.send({ type: "presence", state });
  ann.send({ type: "presence", state: "idle" });
  assert.equal((await owner.take("presence")).state, "idle");
  assert(
    !old.fresh().some((m) => ["presence", "users"].includes(m.type)),
    "Older apps get nothing extra",
  );
  await say(ann, "still here");
  console.log("Activity checks, limits and older clients passed");

  // Hiding forgets the activity, and nothing about presence is stored
  ann.send({ type: "presence", state: "invisible" });
  await owner.take("users", lacks(ann.id));
  await wait(3200);
  owner.mark();
  ann.send({ type: "presence", state: "online" });
  const list = await owner.take("users", has(ann.id));
  assert(!list.users.find((u) => u.id === ann.id).activity);
  for (const f of fs.readdirSync(root))
    assert.doesNotMatch(
      fs.readFileSync(path.join(root, f), "utf8"),
      /invisible|Terraria|Hades/,
    );
  for (const c of [owner, ann, old]) c.close();
  console.log("Forgotten activity and untouched files passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    child?.kill();
    // Windows frees the files a moment after the process has ended.
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
    setTimeout(() => process.exit(), 200);
  });

"use strict";
// Server management against the real core: admission, bans, invites, permissions, storage.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { spawn } = require("node:child_process"),
  { createHash, randomBytes, randomUUID } = require("node:crypto"),
  { createInterface } = require("node:readline");
const { connect } = require("./app/room");
const core = path.resolve(
  process.env.CORE ||
    path.join(
      __dirname,
      "app",
      process.platform === "win32" ? "rally-core.exe" : "rally-core",
    ),
);
const running = new Set(),
  roots = [];
function temp() {
  roots.push(fs.mkdtempSync(path.join(os.tmpdir(), "sugar-admin-")));
  return roots.at(-1);
}
// A queue whose take() resolves as soon as a matching event arrives.
function mailbox(label) {
  const items = [],
    waiting = [],
    all = [];
  return {
    all,
    push(m) {
      all.push(m);
      const i = waiting.findIndex((w) => w.match(m));
      if (i >= 0) waiting.splice(i, 1)[0].ok(m);
      else items.push(m);
    },
    take(match, what = "event") {
      const i = items.findIndex(match);
      if (i >= 0) return Promise.resolve(items.splice(i, 1)[0]);
      return new Promise((ok, no) => {
        const entry = {
          match,
          ok(m) {
            clearTimeout(timer);
            ok(m);
          },
        };
        const timer = setTimeout(() => {
          waiting.splice(waiting.indexOf(entry), 1);
          no(Error(label + " is missing " + what));
        }, 8000);
        waiting.push(entry);
      });
    },
  };
}
async function start(root, options) {
  const child = spawn(core, [], { cwd: root }),
    box = mailbox("Host");
  let errors = "";
  running.add(child);
  child.stderr.on("data", (d) => (errors += d));
  child.stdin.on("error", () => {});
  const exit = new Promise((ok) =>
    child.once("exit", () => {
      running.delete(child);
      box.push({ exit: errors || "exit" });
      ok();
    }),
  );
  createInterface({ input: child.stdout }).on("line", (l) =>
    box.push(JSON.parse(l)),
  );
  child.stdin.write(JSON.stringify(options) + "\n");
  const ready = await box.take((m) => m.port || m.exit, "start line");
  if (ready.exit) throw Error(ready.exit);
  const link = (secret = ready.secret) =>
    `sugar://127.0.0.1:${ready.port}/${ready.pin}/${secret}`;
  const raw = (line) => {
    child.stdin.write(line + "\n");
    return box.take((m) => !m.event, "reply");
  };
  return {
    ...ready,
    root,
    link,
    raw,
    box,
    ask: (m) => raw(JSON.stringify(m)),
    ticket: async (o) =>
      link((await raw(JSON.stringify({ type: "ticket", ...o }))).ticket),
    async stop() {
      child.kill();
      await exit;
      assert.equal(errors, "");
    },
  };
}
const identity = () => randomBytes(32).toString("hex"),
  uidOf = (key) => createHash("sha256").update(key).digest("hex").slice(0, 32);
function open(link, name, { owner, key, password } = {}) {
  const box = mailbox(name);
  const socket = connect(
    link,
    name,
    box.push,
    () => box.push({ type: "closed" }),
    owner,
    key,
    password,
  );
  const take = (type, match = () => true) =>
    box.take((m) => m.type === type && match(m), type);
  return {
    ...socket,
    take,
    all: box.all,
    key,
    id: key && uidOf(key),
    outcome: () =>
      box.take(
        (m) => ["welcome", "banned", "denied", "closed"].includes(m.type),
        "join result",
      ),
    async ask(m) {
      socket.send(m);
      return take("admin");
    },
    async refused(m) {
      socket.send(m);
      return (await take("error")).message;
    },
  };
}
async function join(link, name, options = {}) {
  const c = open(link, name, options),
    m = await c.outcome();
  assert.equal(m.type, "welcome", name + " should be admitted");
  c.welcome = m;
  c.id = m.id;
  return c;
}
async function rejected(link, name, options, type = "closed") {
  const c = open(link, name, options),
    m = await c.outcome();
  assert.equal(m.type, type, name + " should be " + type);
  c.close();
  return m;
}
async function say(c, channel, text, direct = []) {
  const id = randomUUID();
  c.send({ type: "chat", id, channel, text, direct });
  await c.take("post", (m) => m.id === id);
  return { id, from: c.id };
}
// Everything sent before this is delivered once it resolves.
async function fence(c, post) {
  c.send({ type: "recover", ...post });
  await c.take("post", (m) => m.id === post.id);
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  roomFile = (root, ext) =>
    path.join(
      root,
      fs.readdirSync(root).find((f) => f.endsWith("." + ext)),
    );

async function membership() {
  const root = temp();
  let h = await start(root, { title: "Members", port: 47940 });
  const keys = { host: identity(), mod: identity() };
  const owner = await join(h.link(), "Host", {
      owner: h.owner,
      key: keys.host,
    }),
    mod = await join(h.link(), "Mod", { key: keys.mod }),
    peer = await join(h.link(), "Peer", { key: identity() }),
    bob = await join(h.link(), "Bob", { key: identity() });
  await owner.ask({ type: "role", key: mod.id, value: "Moderator" });
  await owner.ask({ type: "role", key: peer.id, value: "Moderator" });
  await mod.take("social", (m) => m.meta.roles[peer.id] === "Moderator");
  // Moderator limits
  for (const m of [
    { type: "kick", key: owner.id },
    { type: "ban", key: owner.id, seconds: 0 },
    { type: "ban", key: peer.id, seconds: 0 },
    { type: "kick", key: mod.id },
    { type: "resetLinks" },
    { type: "deleteChannel", kind: "text", key: "missing" },
    { type: "deleteChannel", kind: "roles", key: "gaming" },
    {
      type: "perms",
      kind: "text",
      key: "general",
      view: "Moderator",
      send: "Moderator",
    },
    { type: "afk", key: "Lounge", value: 5 },
    { type: "role", key: bob.id, value: "Moderator" },
    { type: "ban", key: bob.id, seconds: 59 },
    { type: "ban", key: bob.id, seconds: 60, reason: "x".repeat(201) },
    { type: "kick", key: "missing" },
    { type: "renameChannel", kind: "text", key: "gaming", value: "a b" },
    { type: "renameChannel", kind: "text", key: "gaming", value: "general" },
    { type: "renameChannel", kind: "roles", key: "gaming", value: "ok" },
  ])
    assert.match(await mod.refused(m), /^[A-Z].+/);
  for (const m of [{ type: "admin" }, { type: "kick", key: mod.id }])
    await bob.refused(m);
  assert.match(
    await owner.refused({ type: "role", key: bob.id, value: "Owner" }),
    /role/,
  );
  assert(!bob.all.some((m) => m.type === "admin"));
  // Moderators delete text channels and voice rooms, members do not.
  assert(mod.welcome.features.includes("moderator-delete"));
  for (const [kind, key] of [
    ["text", "scrap"],
    ["voice", "Scrap"],
  ]) {
    await owner.ask({ type: "channel", key: kind, value: key });
    const gone = { type: "deleteChannel", kind, key };
    assert.match(await bob.refused(gone), /moderators/);
    const { audit } = await mod.ask(gone);
    assert.equal(audit[0].action, "channel.delete");
    assert.equal(audit[0].actor, mod.id);
    await bob.take("social", (m) => !m.meta[kind].includes(key));
    assert.match(await mod.refused(gone), /no longer exists/);
  }
  // Kick while the target floods the server, then rejoin with the main link.
  let flood = true;
  const spam = (async () => {
    for (let n = 0; flood; n++) {
      if (n < 60)
        bob.send({
          type: "chat",
          id: randomUUID(),
          channel: "general",
          text: "x",
        });
      else bob.send({ type: "media", to: owner.id, packet: "x" });
      bob.send({ type: "media", to: owner.id, packet: "x" });
      await wait(2);
    }
  })();
  await owner.take("media");
  const state = await mod.ask({ type: "kick", key: bob.id, reason: "Loud" });
  assert.deepEqual(await bob.take("kicked"), {
    type: "kicked",
    reason: "Loud",
  });
  assert(!state.members.some((m) => m.id === bob.id && m.online));
  const again = await join(h.link(), "Bob", { key: bob.key });
  await bob.take("closed");
  flood = false;
  await spam;
  // The old connection must not have removed the new one.
  const post = await say(again, "general", "still here");
  await fence(owner, post);
  assert(
    (await owner.ask({ type: "admin" })).members.some(
      (m) => m.id === bob.id && m.online,
    ),
  );
  // Without an identity
  const nobody = await join(h.link(), "Nobody");
  await mod.ask({ type: "kick", key: nobody.id });
  await nobody.take("kicked");
  // Bans
  await mod.ask({ type: "ban", key: bob.id, seconds: 3600, reason: "Spam" });
  const kicked = await again.take("kicked");
  assert(
    kicked.banned && kicked.until > Date.now() && kicked.reason === "Spam",
  );
  assert.deepEqual(
    await rejected(h.link(), "Bob", { key: bob.key }, "banned"),
    {
      type: "banned",
      reason: "Spam",
      until: kicked.until,
    },
  );
  const eve = await join(h.link(), "Eve", { key: identity() });
  await owner.ask({ type: "ban", key: eve.id, seconds: 0, reason: "" });
  assert.equal((await eve.take("kicked")).until, null);
  const admin = await owner.ask({ type: "admin" });
  assert.deepEqual(admin.bans.map((b) => [b.name, b.byName]).sort(), [
    ["Bob", "Mod"],
    ["Eve", "Host"],
  ]);
  // A failing disk changes nothing.
  const file = roomFile(root, "admin"),
    before = fs.readFileSync(file, "utf8");
  fs.mkdirSync(file + ".tmp");
  assert.match(await mod.refused({ type: "unban", key: eve.id }), /storage/);
  assert.match(
    await owner.refused({ type: "ban", key: peer.id, seconds: 0 }),
    /storage/,
  );
  assert.equal(fs.readFileSync(file, "utf8"), before);
  fs.rmdirSync(file + ".tmp");
  await say(peer, "general", "not banned");
  // Known members can be managed while offline.
  peer.close();
  await owner.take("users", (m) => !m.users.some((u) => u.id === peer.id));
  await owner.ask({ type: "role", key: peer.id, value: "Reader" });
  await h.stop();
  const saved = JSON.parse(fs.readFileSync(file)),
    until = Date.now() + 1500;
  saved.bans[bob.id].until = until;
  fs.writeFileSync(file, JSON.stringify(saved));
  h = await start(root, { id: path.basename(file, ".admin") });
  await rejected(h.link(), "Eve", { key: eve.key }, "banned");
  await rejected(h.link(), "Bob", { key: bob.key }, "banned");
  const mod2 = await join(h.link(), "Mod", { key: keys.mod });
  await mod2.ask({ type: "unban", key: eve.id });
  await join(h.link(), "Eve", { key: eve.key });
  await mod2.refused({ type: "unban", key: eve.id });
  await wait(Math.max(0, until - Date.now()) + 30);
  await join(h.link(), "Bob", { key: bob.key });
  const reader = await join(h.link(), "Peer", { key: peer.key });
  assert.equal(reader.welcome.meta.roles[peer.id], "Reader");
  // Audit
  const { audit, bans, members, stats } = await mod2.ask({ type: "admin" });
  assert.deepEqual(bans, []);
  const find = (action, target) =>
    audit.find((a) => a.action === action && a.target === target);
  assert.equal(find("kick", bob.id).detail, "Loud");
  assert.equal(find("kick", bob.id).actorName, "Mod");
  assert.equal(find("ban", eve.id).actor, owner.id);
  assert.equal(find("unban", eve.id).targetName, "Eve");
  assert.equal(find("role", peer.id).detail, "Reader");
  assert.equal(
    audit.filter((a) => a.action === "member.join" && a.target === keys.mod)
      .length +
      audit.filter((a) => a.action === "member.join" && a.target === mod.id)
        .length,
    1,
  );
  assert(audit.every((a, i) => !i || a.time <= audit[i - 1].time));
  assert(
    members.find((m) => m.id === owner.id && !m.online && m.role === "Owner"),
  );
  assert.match(
    await mod2.refused({ type: "ban", key: owner.id, seconds: 0 }),
    /role/,
  );
  assert(stats.connected >= 4 && stats.bytesIn > 0 && stats.bytesOut > 0);
  assert(
    stats.storage > 0 && stats.peers.every((p) => p.since && p.bytesOut > 0),
  );
  if (process.platform === "linux") assert(stats.memory > 100000);
  await h.stop();
  console.log("Moderation, bans, failed writes, audit and statistics passed");
}

async function invites() {
  const root = temp();
  let h = await start(root, { title: "Invites", port: 47941 });
  const owner = await join(h.link(), "Host", {
    owner: h.owner,
    key: identity(),
  });
  // Bad commands answer once, in order, and never stop the server.
  for (const bad of [
    "nonsense",
    "",
    "[]",
    "7",
    '{"type":"nope"}',
    '{"type":"ticket"}',
    '{"type":"ticket","seconds":604801}',
    '{"type":"ticket","seconds":-1}',
    '{"type":"ticket","seconds":1,"uses":1001}',
    '{"type":"ticket","seconds":1,"label":"' + "x".repeat(41) + '"}',
    '{"type":"ticket","seconds":1,"kind":"other"}',
  ])
    assert.equal(typeof (await h.raw(bad)).error, "string", bad);
  const once = await h.ticket({ seconds: 0, uses: 1, label: "Friends" });
  // Ten clients race for the one use.
  const race = await Promise.all(
    Array.from({ length: 10 }, async (_, n) => {
      const c = open(once, "Racer" + n, { key: identity() });
      return [c, (await c.outcome()).type];
    }),
  );
  const winners = race.filter(([, type]) => type === "welcome");
  assert.equal(winners.length, 1);
  const [winner] = winners[0];
  await rejected(once, "Late", { key: identity() });
  let state = await owner.ask({ type: "admin" });
  const listed = state.invites.find((i) => i.label === "Friends");
  assert.deepEqual([listed.uses, listed.max, listed.expires], [1, 1, null]);
  assert(!("hash" in listed));
  assert(!JSON.stringify(state).includes(once.slice(-64)));
  assert(
    !fs.readFileSync(roomFile(root, "admin"), "utf8").includes(once.slice(-64)),
  );
  // The winner is a member now and costs no further use.
  winner.close();
  await winner.take("closed");
  await owner.take("users", (m) => m.users.length === 1);
  const back = await join(once, "Winner", { key: winner.key });
  back.close();
  // Expiry
  const short = await h.ticket({ seconds: 1 });
  await wait(1050);
  await rejected(short, "Slow", { key: identity() });
  // Revocation
  const link = await h.ticket({ seconds: 600, uses: 5, label: "Gone" });
  const guest = await join(link, "Guest", { key: identity() });
  state = await owner.ask({ type: "admin" });
  const target = state.invites.find((i) => i.label === "Gone");
  assert.equal(target.uses, 1);
  state = await owner.ask({ type: "revokeInvite", key: target.id });
  assert(!state.invites.some((i) => i.id === target.id));
  await rejected(link, "Refused", { key: identity() });
  await owner.refused({ type: "revokeInvite", key: target.id });
  // Persistence, except for relay links
  const lasting = await h.ticket({ seconds: 0, uses: 2, label: "Stay" }),
    relay = await h.ticket({ seconds: 0, label: "Relay", kind: "internet" });
  await join(relay, "Remote", { key: identity() });
  const id = path.basename(roomFile(root, "admin"), ".admin");
  await h.stop();
  h = await start(root, { id });
  await rejected(relay, "Remote2", { key: identity() });
  await join(lasting, "Stays", { key: identity() });
  // Reset
  const host = await join(h.link(), "Host", { owner: h.owner, key: owner.key }),
    old = h.link();
  state = await host.ask({ type: "resetLinks" });
  assert.deepEqual(state.invites, []);
  const event = await h.box.take((m) => m.event === "links", "links event");
  assert.match(event.secret, /^[a-f0-9]{64}$/);
  for (const dead of [old, lasting, h.link(h.sessionToken)])
    await rejected(dead, "Stranger", { key: identity() });
  await join(old, "Guest", { key: guest.key });
  await join(h.link(event.secret), "New", { key: identity() });
  await join(h.link(event.sessionToken), "Local", { key: identity() });
  // Ban with reset
  const target2 = await join(h.link(event.secret), "Bad", { key: identity() });
  await host.ask({ type: "ban", key: target2.id, seconds: 0, reset: true });
  const second = await h.box.take((m) => m.event === "links", "links event");
  assert.notEqual(second.secret, event.secret);
  await rejected(h.link(event.secret), "Alias", { key: identity() });
  await rejected(h.link(second.secret), "Bad", { key: target2.key }, "banned");
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, id + ".json"))).secret,
    second.secret,
  );
  await h.stop();
  h = await start(root, { id });
  assert.equal(h.secret, second.secret);
  await h.stop();
  console.log(
    "Invite limits, race, expiry, revocation, reset and commands passed",
  );
}

async function channels() {
  const root = temp();
  let h = await start(root, {
    title: "Channels",
    port: 47942,
    template: {
      text: ["general", "staff", "news"],
      voice: ["Lounge", "Den", "AFK"],
      perms: { "text/staff": { view: "Moderator", send: "Member" } },
      afk: { zone: "AFK", minutes: 10 },
      music: { Den: true },
    },
  });
  const hostKey = identity();
  const owner = await join(h.link(), "Host", { owner: h.owner, key: hostKey });
  assert.deepEqual(owner.welcome.meta.music, { Den: true });
  assert.deepEqual(owner.welcome.meta.perms["text/staff"], {
    view: "Moderator",
    send: "Moderator",
  });
  const open1 = await say(owner, "general", "public"),
    secret = await say(owner, "staff", "hush-post");
  const guest = await join(h.link(), "Guest", { key: identity() });
  owner.send({ type: "edit", ...secret, value: "hush-edit" });
  owner.send({ type: "pin", ...secret });
  owner.send({ type: "react", ...secret, value: "🔥" });
  await owner.take("social", (m) =>
    Object.values(m.meta.changes).some((c) => c.reactions),
  );
  const direct = randomUUID();
  owner.send({
    type: "chat",
    id: direct,
    channel: "staff",
    text: "hush-direct",
    direct: [guest.id],
  });
  await owner.take("post", (m) => m.id === direct);
  for (const m of [
    { type: "recover", ...secret },
    { type: "react", ...secret, value: "👍" },
    { type: "chat", id: randomUUID(), channel: "staff", text: "intrusion" },
  ])
    guest.send(m);
  await fence(guest, open1);
  const second = await join(h.link(), "Second", { key: identity() });
  for (const c of [guest, second]) {
    const seen = JSON.stringify(c.all);
    for (const s of ["hush", "staff", secret.id, direct, "intrusion"])
      assert(!seen.includes(s), "Leaked " + s);
  }
  assert(!JSON.stringify(owner.all).includes("intrusion"));
  assert(!JSON.stringify(owner.all).includes("👍"));
  // Access changes
  await owner.ask({ type: "role", key: guest.id, value: "Moderator" });
  await guest.take("social", (m) => m.meta.text.includes("staff"));
  const gained = await guest.take("history");
  assert.deepEqual(
    gained.posts.map((p) => p.text),
    ["public", "hush-post", "hush-direct"],
  );
  await owner.ask({ type: "role", key: guest.id, value: "Member" });
  assert.deepEqual(
    (await guest.take("history")).posts.map((p) => p.text),
    ["public"],
  );
  assert(!second.all.some((m) => m.type === "history"));
  // Read only channel
  await owner.ask({
    type: "perms",
    kind: "text",
    key: "news",
    view: "Reader",
    send: "Moderator",
  });
  guest.send({ type: "chat", id: randomUUID(), channel: "news", text: "spam" });
  await fence(guest, open1);
  assert(!JSON.stringify(owner.all).includes('"spam"'));
  for (const bad of [
    {
      type: "perms",
      kind: "text",
      key: "news",
      view: "Nobody",
      send: "Member",
    },
    {
      type: "perms",
      kind: "text",
      key: "news",
      view: "Reader",
      send: "Reader",
    },
    { type: "perms", kind: "voice", key: "Attic", send: "Member" },
    { type: "afk", key: "Den", value: 121 },
    { type: "afk", key: "Attic", value: 5 },
  ])
    await owner.refused(bad);
  // Voice
  guest.send({ type: "voice", active: true, zone: "Den" });
  const inZone = (who, zone, voice) => (m) =>
    m.users.some(
      (u) => u.id === who.id && u.zone === zone && u.voice === voice,
    );
  await owner.take("users", inZone(guest, "Den", true));
  await owner.ask({
    type: "renameChannel",
    kind: "voice",
    key: "Den",
    value: "Cave",
  });
  assert.equal((await guest.take("moved")).zone, "Cave");
  await owner.take("users", inZone(guest, "Cave", true));
  // Music quality follows a rename and leaves with the channel.
  await owner.take("social", (m) => m.meta.music?.Cave && !m.meta.music.Den);
  await owner.ask({
    type: "perms",
    kind: "voice",
    key: "Lounge",
    send: "Owner",
  });
  await owner.ask({ type: "deleteChannel", kind: "voice", key: "Cave" });
  await owner.take(
    "social",
    (m) => !m.meta.voice.includes("Cave") && !m.meta.music.Cave,
  );
  assert.equal((await guest.take("moved")).zone, "AFK");
  await owner.ask({ type: "perms", kind: "voice", key: "AFK", send: "Owner" });
  assert.equal((await guest.take("moved")).zone, null);
  await owner.take("users", inZone(guest, null, false));
  guest.send({ type: "voice", active: true, zone: "Lounge" });
  await guest.take("error");
  await owner.ask({
    type: "renameChannel",
    kind: "voice",
    key: "AFK",
    value: "Away",
  });
  await owner.take("social", (m) => m.meta.afk?.zone === "Away");
  await owner.ask({ type: "deleteChannel", kind: "voice", key: "Away" });
  await owner.take("social", (m) => !m.meta.afk && m.meta.voice.length === 1);
  assert.match(
    await owner.refused({
      type: "deleteChannel",
      kind: "voice",
      key: "Lounge",
    }),
    /last/,
  );
  // Hidden renames stay hidden, visible ones arrive before the new list.
  await owner.ask({
    type: "renameChannel",
    kind: "text",
    key: "staff",
    value: "crew",
  });
  const swap = await say(owner, "news", "first news");
  owner.send({ type: "pin", ...swap });
  await owner.ask({
    type: "renameChannel",
    kind: "text",
    key: "news",
    value: "daily",
  });
  await guest.take("channels", (m) => m.from === "news" && m.to === "daily");
  assert(!JSON.stringify(guest.all).includes("crew"));
  await guest.take("social", (m) => m.meta.text.includes("daily"));
  const order = guest.all.findIndex(
    (m) => m.type === "channels" && m.to === "daily",
  );
  assert.equal(guest.all[order + 1].type, "social");
  assert(guest.all[order + 1].meta.text.includes("daily"));
  // A new channel with the old name starts empty, twice.
  await owner.ask({ type: "channel", key: "text", value: "news" });
  await guest.take("social", (m) => m.meta.text.includes("news"));
  await say(owner, "news", "second news");
  await owner.ask({ type: "deleteChannel", kind: "text", key: "news" });
  await guest.take("channels", (m) => m.op === "delete" && m.to === null);
  await owner.ask({ type: "channel", key: "text", value: "news" });
  await guest.take("social", (m) => m.meta.text.includes("news"));
  await say(owner, "news", "third news");
  // A failing disk keeps the log and the list as they were.
  const id = path.basename(roomFile(root, "admin"), ".admin"),
    log = path.join(root, id + ".jsonl"),
    size = fs.statSync(log).size,
    blocked = path.join(root, id + ".social.tmp");
  fs.mkdirSync(blocked);
  await owner.refused({ type: "deleteChannel", kind: "text", key: "news" });
  assert.equal(fs.statSync(log).size, size);
  fs.rmdirSync(blocked);
  const check = (welcome) => {
    assert.deepEqual(
      welcome.history.map((p) => [p.channel, p.text]),
      [
        ["general", "public"],
        ["crew", "hush-post"],
        ["crew", "hush-direct"],
        ["daily", "first news"],
        ["news", "third news"],
      ],
    );
    assert.deepEqual(welcome.meta.text, ["general", "crew", "daily", "news"]);
    const { changes, perms } = welcome.meta;
    assert.equal(
      changes[secret.from + "/" + secret.id].snapshot.channel,
      "crew",
    );
    assert.equal(changes[swap.from + "/" + swap.id].snapshot.channel, "daily");
    assert.equal(perms["text/crew"].view, "Moderator");
    assert.equal(perms["text/daily"].send, "Moderator");
  };
  check((await join(h.link(), "Host", { owner: h.owner })).welcome);
  // A snapshot taken during traffic opens as a consistent room.
  let busy = true;
  const traffic = (async () => {
    for (let n = 0; busy; n++) {
      second.send({
        type: "chat",
        id: randomUUID(),
        channel: "general",
        text: "traffic " + n,
      });
      await wait(25);
    }
  })();
  await owner.take("post", (m) => m.text === "traffic 1");
  const { snapshot } = await h.ask({ type: "snapshot" });
  busy = false;
  await traffic;
  assert.match(snapshot, /^\.snap-[a-f0-9-]{36}$/);
  const copy = path.join(root, snapshot);
  if (process.platform !== "win32")
    assert.equal(fs.statSync(copy).mode & 0o777, 0o700);
  assert.deepEqual(
    fs.readdirSync(copy).sort(),
    ["admin", "json", "jsonl", "social"].map((x) => id + "." + x),
  );
  const lines = fs.readFileSync(path.join(copy, id + ".jsonl"), "utf8");
  assert(
    lines.endsWith("\n") && fs.readFileSync(log, "utf8").startsWith(lines),
  );
  lines.trim().split("\n").forEach(JSON.parse);
  await h.stop();
  const strip = (dir) => {
    const file = path.join(dir, id + ".jsonl");
    const keep = fs
      .readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => !l.includes('"traffic '));
    fs.writeFileSync(file, keep.join("\n"));
  };
  strip(root);
  strip(copy);
  // A crash between the marker and the channel list, or within a line, loses nothing.
  fs.appendFileSync(
    log,
    '{"type":"drop","channel":"daily","op":"unfinished"}\n{"type":"po',
  );
  for (const dir of [root, copy]) {
    h = await start(dir, { id });
    check((await join(h.link(), "Host", { owner: h.owner })).welcome);
    const guest = await join(h.link(), "New", { key: identity() });
    assert(!JSON.stringify(guest.welcome).includes("hush"));
    assert(!JSON.stringify(guest.welcome).includes("crew"));
    await h.stop();
  }
  console.log(
    "Permissions, hidden channels, voice moves, renames, removal, crash recovery and snapshots passed",
  );
}

async function sealed() {
  const root = temp(),
    passphrase = randomUUID();
  let h = await start(root, { title: "Sealed", port: 47943, passphrase });
  const owner = await join(h.link(), "Hostname", {
      owner: h.owner,
      key: identity(),
    }),
    guest = await join(h.link(), "Visiblename", { key: identity() });
  await say(owner, "gaming", "sealed text");
  await h.ticket({ seconds: 0, label: "Labelled" });
  await owner.ask({
    type: "renameChannel",
    kind: "text",
    key: "gaming",
    value: "arcade",
  });
  await owner.ask({
    type: "ban",
    key: guest.id,
    seconds: 0,
    reason: "Because",
  });
  await guest.take("kicked");
  await h.stop();
  const id = path.basename(roomFile(root, "admin"), ".admin");
  for (const ext of ["admin", "social", "jsonl"]) {
    const text = fs.readFileSync(path.join(root, id + "." + ext), "utf8");
    for (const s of [
      "Visiblename",
      "Hostname",
      "Labelled",
      "Because",
      "arcade",
      guest.id,
      "ban",
      "{",
    ])
      if (s.length > 3 || s === "{")
        assert(!text.includes(s), ext + " shows " + s);
  }
  await assert.rejects(start(root, { id, passphrase: "wrong passphrase" }));
  h = await start(root, { id, passphrase });
  await rejected(h.link(), "Visiblename", { key: guest.key }, "banned");
  const { welcome } = await join(h.link(), "Hostname", { owner: h.owner });
  assert.deepEqual(
    welcome.history.map((p) => [p.channel, p.text]),
    [["arcade", "sealed text"]],
  );
  await h.stop();
  console.log("Encrypted administration, ban and rename after restart passed");
}

async function setup() {
  const empty = temp();
  for (const template of [
    [],
    "x",
    { text: [] },
    { text: ["a", "a"] },
    { text: ["a b"] },
    { voice: "Lounge" },
    { text: Array.from({ length: 65 }, (_, n) => "c" + n) },
    { roles: {} },
    { perms: { "text/none": { view: "Member" } } },
    { perms: { "text/general": { view: "Admin" } } },
    { perms: { "text/general": { send: "Reader" } } },
    { perms: { "voice/Lounge": { view: "Member" } } },
    { afk: { zone: "Attic", minutes: 5 } },
    { afk: { zone: "Lounge", minutes: 0 } },
  ])
    await assert.rejects(
      start(empty, { title: "Bad", port: 47944, template }),
      /emplate/,
    );
  assert.deepEqual(fs.readdirSync(empty), []);
  // A headless server names its owner at launch, and only for that launch.
  const root = temp(),
    key = identity(),
    boss = uidOf(key);
  let h = await start(root, { title: "Headless", port: 47945, owner: boss });
  const id = path.basename(roomFile(root, "json"), ".json");
  let owner = await join(h.link(), "Boss", { key });
  if (owner.welcome.meta.roles[boss] !== "Owner") {
    await h.stop();
    console.log("Template checks passed. Not a headless build, owner skipped");
    return;
  }
  const helper = await join(h.link(), "Helper", { key: identity() });
  await owner.ask({ type: "role", key: helper.id, value: "Moderator" });
  assert.match(
    await helper.refused({ type: "ban", key: boss, seconds: 0 }),
    /role/,
  );
  await owner.refused({ type: "role", key: helper.id, value: "Owner" });
  await owner.ask({ type: "resetLinks" });
  await h.stop();
  await assert.rejects(start(root, { id, owner: "short" }), /owner/);
  h = await start(root, { id });
  owner = await join(h.link(), "Boss", { key });
  assert.equal(owner.welcome.meta.roles[boss], undefined);
  await owner.refused({ type: "resetLinks" });
  await h.stop();
  console.log("Template validation and headless owner passed");
}
// Party rooms live beside the saved channels and follow the same moderation.
async function parties() {
  const h = await start(temp(), { title: "Parties", port: 47946 });
  const owner = await join(h.link(), "Host", {
      owner: h.owner,
      key: identity(),
    }),
    guest = await join(h.link(), "Guest", { key: identity() });
  await owner.take("users", (m) => m.users.length === 2);
  guest.send({ type: "party", action: "start", title: "Raid" });
  const { zone } = (await guest.take("party", (m) => m.party)).party;
  guest.send({ type: "voice", zone, active: true });
  const inside = (m) =>
    m.users.some((u) => u.id === guest.id && u.voice && u.zone === zone);
  await owner.take("users", inside);
  // Changing the server must not end a party call.
  await owner.ask({ type: "channel", key: "text", value: "extra" });
  await owner.ask({
    type: "perms",
    kind: "voice",
    key: "Lounge",
    send: "Owner",
  });
  await fence(guest, await say(owner, "general", "still here"));
  assert(!guest.all.some((m) => m.type === "moved"));
  owner.send({ type: "party", action: "none" });
  await owner.ask({ type: "kick", key: guest.id });
  await guest.take("kicked");
  await owner.take("parties", (m) => m.parties.length === 0);
  await h.stop();
  console.log("Party calls survive server changes and end with a kick passed");
}
// Artwork is only sent when it changes, and access rules still apply.
async function artwork() {
  const h = await start(temp(), { title: "Art", port: 47947 }),
    key = identity(),
    link = h.link();
  const owner = await join(link, "Host", { owner: h.owner, key: identity() }),
    guest = await join(link, "Guest", { key });
  const icon =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABA" +
    "A".repeat(80000);
  owner.send({ type: "theme", key: "icon", value: icon });
  assert.equal(
    (await guest.take("social", (m) => m.meta.icon)).meta.icon,
    icon,
  );
  const post = await say(owner, "general", "hello");
  owner.send({ type: "react", ...post, value: "👍" });
  const { meta } = await guest.take("social");
  assert(meta.changes[post.from + "/" + post.id].reactions["👍"][owner.id]);
  for (const k of ["icon", "background", "assets"]) assert(!(k in meta), k);
  owner.send({ type: "theme", key: "icon", value: "" });
  assert.equal((await guest.take("social")).meta.icon, "");
  // The same person joining again takes over from the first connection.
  const second = await join(link, "Guest", { key });
  await guest.take("replaced");
  await guest.take("closed");
  await fence(second, await say(owner, "general", "still in"));
  await h.stop();
  console.log("Artwork updates and replaced connections passed");
}
async function aftermath() {
  const root = temp(),
    keys = { host: identity(), mod: identity() };
  let h = await start(root, { title: "After", port: 47949 });
  let owner = await join(h.link(), "Host", { owner: h.owner, key: keys.host });
  let mod = await join(h.link(), "Mod", { key: keys.mod });
  await owner.ask({ type: "role", key: mod.id, value: "Moderator" });
  // Hidden channels stay out of a moderator's activity, also once they are gone.
  const hide = async (name) => {
    await owner.ask({ type: "channel", key: "text", value: name });
    const rule = { kind: "text", view: "Owner", send: "Owner" };
    return owner.ask({ type: "perms", key: name, ...rule });
  };
  await hide("plans");
  const rename = { type: "renameChannel", kind: "text" };
  await owner.ask({ ...rename, key: "plans", value: "secret" });
  assert.match(
    await mod.refused({ type: "channel", key: "text", value: "secret" }),
    /not available/,
  );
  const activity = async (c) =>
    JSON.stringify((await c.ask({ type: "admin" })).audit);
  assert.doesNotMatch(await activity(mod), /plans|secret|private/);
  // A moderator cannot delete a channel that is hidden from them, or learn of it.
  assert.match(
    await mod.refused({ type: "deleteChannel", kind: "text", key: "secret" }),
    /no longer exists/,
  );
  await owner.ask({ type: "deleteChannel", kind: "text", key: "secret" });
  assert.doesNotMatch(await activity(mod), /plans|secret|private/);
  assert.match(await activity(owner), /plans.*secret|secret.*plans/);
  assert.doesNotMatch(await activity(owner), /private/);
  // Banned moderators come back as members, and readers stay readers.
  for (const [before, after] of [
    ["Moderator", undefined],
    ["Reader", "Reader"],
  ]) {
    await owner.ask({ type: "role", key: mod.id, value: before });
    await owner.ask({ type: "ban", key: mod.id, seconds: 0 });
    await owner.ask({ type: "unban", key: mod.id });
    mod = await join(h.link(), "Mod", { key: keys.mod });
    assert.equal(mod.welcome.meta.roles[mod.id], after);
  }
  // Others see a member leave before a new connection takes its place.
  await fence(owner, await say(owner, "general", "ready"));
  owner.all.length = 0;
  mod = await join(h.link(), "Mod", { key: keys.mod });
  await fence(owner, await say(owner, "general", "back"));
  assert.deepEqual(
    owner.all.filter((m) => m.type === "users").map((m) => m.users.length),
    [1, 2],
  );
  // Setting up many direct connections at once is not an attack.
  for (let n = 0; n < 700; n++)
    mod.send({ type: "signal", to: "nobody", data: { ice: "x" } });
  mod.send({ type: "ping" });
  const post = await say(owner, "general", "original");
  await fence(mod, post);
  // An edit must not come undone when a deleted channel frees up history.
  owner.send({ type: "edit", ...post, value: "removed" });
  await owner.take("social", (m) =>
    Object.values(m.meta.changes).some((c) => c.edited),
  );
  await owner.ask({ type: "channel", key: "text", value: "busy" });
  for (let n = 0; n < 505; n++) await say(owner, "busy", "line " + n);
  await owner.ask({ type: "deleteChannel", kind: "text", key: "busy" });
  const id = path.basename(roomFile(root, "admin"), ".admin");
  await h.stop();
  // The room now runs on another computer. The old host is an ordinary member.
  h = await start(root, { id });
  owner = await join(h.link(), "New", { owner: h.owner, key: identity() });
  assert.doesNotMatch(JSON.stringify(owner.welcome.history), /original/);
  const { members } = await owner.ask({ type: "admin" });
  assert.deepEqual(
    members.filter((m) => m.role === "Owner").map((m) => m.name),
    ["New"],
  );
  await owner.ask({ type: "ban", key: uidOf(keys.host), seconds: 0 });
  await h.stop();
  console.log(
    "Hidden activity, returning roles, setup bursts, old edits and moved hosts passed",
  );
}
const limit = setTimeout(() => {
  console.error("Timed out");
  running.forEach((c) => c.kill());
  process.exit(1);
}, 60000);
(async () => {
  for (const test of [
    membership,
    invites,
    channels,
    sealed,
    parties,
    artwork,
    aftermath,
    setup,
  ])
    await test();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(limit);
    running.forEach((c) => c.kill());
    for (const r of roots) fs.rmSync(r, { recursive: true, force: true });
  });

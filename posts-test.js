"use strict";
// Voice messages, polls and events against the real core, including hostile requests.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  crypto = require("node:crypto"),
  { spawn } = require("node:child_process"),
  { createInterface } = require("node:readline"),
  { randomUUID, randomBytes } = crypto;
const { connect } = require("./app/room"),
  { save, restore } = require("./app/archive");
const core = path.resolve(
  process.env.CORE ||
    path.join(
      __dirname,
      "app",
      process.platform === "win32" ? "rally-core.exe" : "rally-core",
    ),
);
const roots = [],
  running = new Set();
const temp = () => {
  roots.push(fs.mkdtempSync(path.join(os.tmpdir(), "sugar-posts-")));
  return roots.at(-1);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  identity = () => randomBytes(32).toString("hex");
const MINUTE = 60000,
  DAY = 1440 * MINUTE;

async function start(root, options, env = {}) {
  const child = spawn(core, [], { cwd: root, env: { ...process.env, ...env } });
  running.add(child);
  let errors = "";
  child.stderr.on("data", (d) => (errors += d));
  const lines = [],
    waiting = [];
  const exit = new Promise((ok) => child.once("exit", ok));
  createInterface({ input: child.stdout }).on("line", (l) => {
    const m = JSON.parse(l);
    if (m.event) return;
    if (waiting.length) waiting.shift()(m);
    else lines.push(m);
  });
  const next = () =>
    lines.length ? lines.shift() : new Promise((ok) => waiting.push(ok));
  child.stdin.write(JSON.stringify(options) + "\n");
  const ready = await Promise.race([next(), exit.then(() => null)]);
  if (!ready) throw Error(errors);
  return {
    ...ready,
    link: `sugar://127.0.0.1:${ready.port}/${ready.pin}/${ready.secret}`,
    ask(m) {
      child.stdin.write(JSON.stringify(m) + "\n");
      return next();
    },
    errors: () => errors,
    async stop() {
      child.kill("SIGKILL");
      await exit;
      running.delete(child);
    },
  };
}
async function join(h, name, key = identity(), owner) {
  const all = [];
  let from = 0;
  const socket = connect(
    h.link,
    name,
    (m) => all.push(m),
    () => all.push({ type: "closed" }),
    owner,
    key,
  );
  // Looks only at messages after the last one taken.
  async function take(type, match = () => true) {
    for (let n = 0; n < 400; n++) {
      for (let i = from; i < all.length; i++)
        if (all[i].type === type && match(all[i])) {
          from = i + 1;
          return all[i];
        }
      await wait(20);
    }
    throw Error(name + " is missing " + type);
  }
  const c = { ...socket, all, take, key, name };
  c.welcome = await take("welcome");
  c.id = c.welcome.id;
  // Everything sent before this has been handled once it resolves.
  c.fence = async () => {
    const id = randomUUID();
    socket.send({ type: "poll", op: "get", from: c.id, id });
    await take("polls", (m) => c.id + "/" + id in m.polls);
  };
  c.refused = async (m) => {
    socket.send(m);
    return (await take("error")).message;
  };
  return c;
}
const sound = (size) =>
  Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), randomBytes(size - 4)]);
function begin(c, bytes, over = {}) {
  const id = randomUUID();
  c.send({
    type: "note",
    op: "start",
    id,
    channel: "general",
    seconds: 12.34,
    bytes,
    peaks: [0, 50, 100],
    ...over,
  });
  return id;
}
async function record(c, data, over) {
  const id = begin(c, data.length, over);
  for (let part = 0; part * 48000 < data.length; part++) {
    c.send({
      type: "note",
      op: "part",
      id,
      part,
      data: data.subarray(part * 48000, (part + 1) * 48000).toString("base64"),
    });
    await c.take("note", (m) => m.op === "next" && m.part === part);
  }
  await c.take("note", (m) => m.op === "sent" && m.id === id);
  return id;
}
async function listen(c, id) {
  const parts = [];
  for (let part = 0, count = 1; part < count; part++) {
    c.send({ type: "note", op: "get", id, part });
    const m = await c.take(
      "note",
      (m) =>
        (m.op === "data" && m.id === id && m.part === part) ||
        (m.op === "gone" && m.ids.includes(id)),
    );
    if (m.op === "gone") return null;
    count = m.parts;
    parts.push(Buffer.from(m.data, "base64"));
  }
  return Buffer.concat(parts);
}
const failed = async (c, id) =>
  (await c.take("note", (m) => m.op === "failed" && m.id === id)).message;
const has = (root, ext, bytes) =>
  fs
    .readFileSync(
      path.join(
        root,
        fs.readdirSync(root).find((f) => f.endsWith("." + ext)),
      ),
    )
    .includes(bytes);

async function voice(passphrase) {
  const root = temp(),
    pass = randomUUID();
  let h = await start(root, { title: "Voice", port: 47960, passphrase });
  const owner = await join(h, "Host", identity(), h.owner),
    bob = await join(h, "Bob"),
    eve = await join(h, "Eve");
  assert(owner.welcome.features.includes("voice-notes"));
  const long = sound(100000),
    short = sound(300);
  const a = await record(bob, long, { reply: "someone/else" });
  const post = await eve.take("post", (m) => m.id === a);
  assert.equal(post.text, "Voice message (0:12)");
  assert.equal(post.reply, "someone/else");
  assert.equal(post.voice.seconds, 12.3);
  assert.equal(post.voice.bytes, 100000);
  assert.deepEqual(post.voice.peaks, [0, 50, 100]);
  assert((await listen(eve, post.voice.id)).equals(long));
  // Reusing the ID of a post adds nothing and leaves its sound alone.
  for (const between of [false, true]) {
    if (between) {
      const id = randomUUID();
      bob.send({ type: "chat", channel: "general", id, text: "between" });
      await eve.take("post", (m) => m.id === id);
    }
    begin(bob, 300, { id: a });
    bob.send({
      type: "note",
      op: "part",
      id: a,
      part: 0,
      data: short.toString("base64"),
    });
    const { op } = await bob.take(
      "note",
      (m) => m.id === a && ["sent", "failed"].includes(m.op),
    );
    assert.equal(op, "failed");
    assert((await listen(eve, post.voice.id)).equals(long));
  }
  // A single ordinary message cannot carry forged content.
  const fake = randomUUID();
  bob.send({
    type: "chat",
    channel: "general",
    id: fake,
    text: "fake",
    voice: post.voice,
    poll: { question: "x" },
  });
  const plain = await eve.take("post", (m) => m.id === fake);
  assert(!plain.voice && !plain.poll);
  // Edits would only change the description.
  bob.send({ type: "edit", id: a, from: bob.id, value: "changed" });
  await bob.fence();
  assert(
    !bob.all.some(
      (m) => m.type === "social" && m.meta.changes[bob.id + "/" + a],
    ),
  );

  // Damaged, oversized or misplaced uploads
  for (const over of [
    { bytes: 0 },
    { bytes: 2500001 },
    { bytes: -5 },
    { seconds: 0 },
    { seconds: 400 },
    { seconds: "12" },
    { peaks: [] },
    { peaks: Array(65).fill(1) },
    { peaks: [101] },
    { peaks: ["<b>"] },
    { channel: "nowhere" },
  ])
    assert(await failed(bob, begin(bob, 300, over)));
  bob.send({ type: "note", op: "start", id: "../../x", channel: "general" });
  const part = (id, n, data) =>
    bob.send({ type: "note", op: "part", id, part: n, data });
  for (const [n, data] of [
    [1, short.toString("base64")],
    [0, "%%%"],
    [0, randomBytes(300).toString("base64")],
    [0, sound(301).toString("base64")],
  ]) {
    const id = begin(bob, 300);
    part(id, n, data);
    assert.match(await failed(bob, id), /damaged/);
  }
  const dropped = begin(bob, 300);
  bob.send({ type: "note", op: "cancel" });
  part(dropped, 0, short.toString("base64"));
  await bob.fence();
  assert(!bob.all.some((m) => m.id === dropped && m.type !== "note"));
  for (const id of [randomUUID(), "", 5, "../x"]) {
    eve.send({ type: "note", op: "get", id, part: 0 });
    await eve.take("note", (m) => m.op === "gone");
  }
  eve.send({ type: "note", op: "get", id: post.voice.id, part: 99 });
  await eve.take("note", (m) => m.op === "gone");

  // Channel permissions are checked for every request, also after a rename.
  owner.send({
    type: "perms",
    kind: "text",
    key: "general",
    view: "Moderator",
    send: "Moderator",
  });
  await eve.take("social", (m) => !m.meta.text.includes("general"));
  assert.equal(await listen(eve, post.voice.id), null);
  assert((await listen(owner, post.voice.id)).equals(long));
  assert.match(await failed(bob, begin(bob, 300)), /can't post/);
  owner.send({
    type: "renameChannel",
    kind: "text",
    key: "general",
    value: "staff",
  });
  await owner.take("channels");
  // Someone else's channel with the old name does not open the recording.
  owner.send({ type: "channel", key: "text", value: "general" });
  await eve.take("social", (m) => m.meta.text.includes("general"));
  assert.equal(await listen(eve, post.voice.id), null);
  assert((await listen(owner, post.voice.id)).equals(long));

  // Snapshots and backups carry the audio.
  const second = await record(owner, short, { channel: "gaming" }),
    note = owner.all.find((m) => m.type === "post" && m.id === second).voice.id;
  const { snapshot } = await h.ask({ type: "snapshot" });
  const id = fs
    .readdirSync(root)
    .find((f) => f.endsWith(".json"))
    .slice(0, 36);
  const file = path.join(temp(), "room.sugarbackup"),
    dest = temp();
  await save(path.join(root, snapshot), id, file, pass);
  assert.equal(await restore(dest, file, pass), id);
  owner.send({ type: "admin" });
  const { stats } = await owner.take("admin");
  assert(stats.storage > 100300);
  await h.stop();
  // Half a recording after a crash
  const name = path.join(root, id + ".voice"),
    size = fs.statSync(name).size;
  assert.equal(has(root, "voice", short), !passphrase);
  fs.appendFileSync(name, fs.readFileSync(name).subarray(0, 5000));

  for (const place of [root, dest]) {
    h = await start(place, { id, passphrase });
    assert.equal(fs.statSync(path.join(place, id + ".voice")).size, size);
    const again = await join(h, "Host", owner.key, h.owner),
      guest = await join(h, "Eve", eve.key);
    assert((await listen(again, post.voice.id)).equals(long));
    assert((await listen(guest, note)).equals(short));
    assert.equal(await listen(guest, post.voice.id), null);
    // Deleting the post wipes the sound from the disk.
    again.send({ type: "delete", from: owner.id, id: second });
    await guest.take("social", (m) => m.meta.changes[owner.id + "/" + second]);
    assert.equal(await listen(guest, note), null);
    assert(!has(place, "voice", short));
    // The last one goes with its channel.
    again.send({ type: "deleteChannel", kind: "text", key: "staff" });
    await again.take("channels");
    assert.equal(await listen(again, post.voice.id), null);
    assert.equal(fs.statSync(path.join(place, id + ".voice")).size, 0);
    assert.equal(h.errors(), "");
    await h.stop();
  }
  console.log(
    "Voice messages, permissions, renames, backup, restart and deletion passed" +
      (passphrase ? " with encryption" : ""),
  );
}

async function limits() {
  const root = temp(),
    h = await start(
      root,
      { title: "Small", port: 47961 },
      { RALLY_VOICE_BYTES: "100000" },
    );
  const owner = await join(h, "Host", identity(), h.owner),
    bob = await join(h, "Bob");
  const notes = [];
  for (let n = 0; n < 6; n++) {
    const id = await record(bob, sound(30000));
    notes.push((await owner.take("post", (m) => m.id === id)).voice.id);
  }
  // Oldest first, and everyone hears about it.
  const gone = owner.all
    .filter((m) => m.type === "note" && m.op === "gone")
    .flatMap((m) => m.ids);
  assert(gone.length >= 3);
  assert.deepEqual(gone, notes.slice(0, gone.length));
  assert.equal(await listen(owner, notes[0]), null);
  assert.equal((await listen(owner, notes[5])).length, 30000);
  const file = fs.readdirSync(root).find((f) => f.endsWith(".voice"));
  assert(fs.statSync(path.join(root, file)).size <= 100000);
  // Newcomers learn which ones are missing without asking.
  const late = await join(h, "Late"),
    m = await late.take("note");
  assert.deepEqual(m.ids.sort(), gone.sort());
  let refused;
  for (let n = 0; n < 45 && !refused; n++) {
    begin(bob, 300);
    await wait(25);
    refused = bob.all.find((m) => /a lot of/.test(m.message));
  }
  assert(refused);
  await h.stop();
  console.log("Voice storage limit and upload limit passed");
}

async function polls() {
  const root = temp();
  let h = await start(root, { title: "Polls", port: 47962 });
  const owner = await join(h, "Host", identity(), h.owner),
    bob = await join(h, "Bob"),
    eve = await join(h, "Eve"),
    rita = await join(h, "Rita");
  owner.send({ type: "role", key: rita.id, value: "Reader" });
  await rita.take("social", (m) => m.meta.roles[rita.id] === "Reader");
  const make = (over) => ({
    type: "poll",
    op: "create",
    id: randomUUID(),
    channel: "general",
    question: "What do we play?",
    options: ["Chess", "Go", "Tetris"],
    many: false,
    anonymous: false,
    seconds: 0,
    ...over,
  });
  for (const over of [
    { question: "" },
    { question: "x".repeat(201) },
    { question: "a\nb" },
    { options: ["one"] },
    { options: Array.from({ length: 11 }, (_, n) => "o" + n) },
    { options: ["same", " same "] },
    { options: ["a", ""] },
    { options: ["a", 5] },
    { options: "ab" },
    { seconds: 5 },
    { seconds: 1e9 },
    { channel: "nowhere" },
    { id: "nope" },
  ])
    assert(await bob.refused(make(over)), JSON.stringify(over));
  assert(await rita.refused(make()));

  const open = make(),
    ref = { from: bob.id, id: open.id },
    key = bob.id + "/" + open.id;
  const state = (c, match, k = key) =>
    c
      .take("polls", (m) => m.polls[k] && match(m.polls[k]))
      .then((m) => m.polls[k]);
  const vote = (c, choices, r = ref) =>
    c.send({ type: "poll", op: "vote", ...r, choices });
  bob.send(open);
  const post = await eve.take("post", (m) => m.id === open.id);
  assert.equal(post.text, "Poll: What do we play?\n1. Chess\n2. Go\n3. Tetris");
  assert.deepEqual(post.poll.options, open.options);
  assert.deepEqual((await state(eve, () => true)).counts, [0, 0, 0]);
  const find = async (c, m) => {
    c.send({ seq: 1, ...m });
    return (await c.take(m.type)).posts;
  };
  const query = { type: "search", terms: ["tetris"] };
  const [hit] = await find(eve, query);
  assert.equal(hit.id, open.id);
  assert.equal(hit.text, post.text);
  assert.deepEqual(
    (await find(eve, { type: "context", ...ref })).find((p) => p.id === open.id)
      .poll,
    post.poll,
  );
  vote(eve, [1]);
  let s = await state(bob, (p) => p.voters === 1);
  assert.deepEqual(s.counts, [0, 1, 0]);
  assert.deepEqual(s.who, [[], [{ id: eve.id, name: "Eve" }], []]);
  assert.equal(s.mine, null);
  assert.deepEqual((await state(eve, (p) => p.voters === 1)).mine, [1]);
  vote(eve, [2]);
  assert.deepEqual(
    (await state(bob, (p) => p.counts[2] === 1)).counts,
    [0, 0, 1],
  );
  for (const bad of [[0, 1], [3], [-1], ["0"], [1.5]])
    assert(
      await eve.refused({ type: "poll", op: "vote", ...ref, choices: bad }),
    );
  assert.match(
    await rita.refused({ type: "poll", op: "vote", ...ref, choices: [0] }),
    /can't vote/,
  );
  // The same ID again must not reset the votes.
  assert(await bob.refused(open));
  vote(eve, []);
  await state(bob, (p) => p.voters === 0);
  vote(eve, [0]);
  bob.send({ type: "edit", ...ref, value: "Other question" });
  assert(await eve.refused({ type: "poll", op: "close", ...ref }));
  await state(bob, (p) => p.voters === 1);

  // Nobody learns who voted in an anonymous poll, not even its author or the owner.
  const secret = make({ anonymous: true, many: true }),
    hidden = { from: eve.id, id: secret.id },
    secretKey = eve.id + "/" + secret.id;
  eve.send(secret);
  await bob.take("post", (m) => m.id === secret.id);
  vote(bob, [0, 2], hidden);
  assert.deepEqual(
    (await state(bob, (p) => p.voters === 1, secretKey)).mine,
    [0, 2],
  );
  for (const c of [owner, eve, rita]) {
    s = await state(c, (p) => p.voters === 1, secretKey);
    assert.deepEqual(s.counts, [1, 0, 1]);
    assert(!s.who && !s.mine);
  }
  owner.send({ type: "admin" });
  await owner.take("admin");
  for (const c of [owner, eve, rita])
    for (const m of c.all)
      if (m.polls?.[secretKey])
        assert(!JSON.stringify(m.polls[secretKey]).includes(bob.id));

  const brief = make({ seconds: 60 });
  bob.send(brief);
  s = await state(eve, () => true, bob.id + "/" + brief.id);
  assert(s.ends > Date.now() + 50000 && !s.closed);

  // Hidden channels hide their polls.
  owner.send({
    type: "perms",
    kind: "text",
    key: "general",
    view: "Moderator",
    send: "Moderator",
  });
  await eve.take("polls", (m) => m.all && !Object.keys(m.polls).length);
  assert.deepEqual(await find(eve, query), []);
  assert(!(await find(eve, { type: "context", ...ref })));
  eve.send({ type: "poll", op: "get", ...ref });
  assert.equal(
    (await eve.take("polls", (m) => key in m.polls)).polls[key],
    null,
  );
  vote(eve, [2]);
  // It must arrive while Eve still can't see the poll.
  await eve.fence();
  owner.send({
    type: "renameChannel",
    kind: "text",
    key: "general",
    value: "lobby",
  });
  owner.send({
    type: "perms",
    kind: "text",
    key: "lobby",
    view: "Reader",
    send: "Member",
  });
  s = await state(eve, () => true);
  assert.deepEqual(s.counts, [1, 0, 0]);

  // A moderator closes it early, which is logged.
  owner.send({ type: "poll", op: "close", ...ref });
  await state(eve, (p) => p.closed);
  const log = await owner.take(
    "admin",
    (m) => m.audit[0]?.action === "poll.close",
  );
  assert.equal(log.audit[0].detail, "lobby");
  assert.match(
    await eve.refused({ type: "poll", op: "vote", ...ref, choices: [1] }),
    /closed/,
  );
  await h.stop();

  // Votes survive a restart. The time limit passes even while nobody hosts.
  const file = path.join(
      root,
      fs.readdirSync(root).find((f) => f.endsWith(".extra")),
    ),
    data = JSON.parse(fs.readFileSync(file));
  data.polls[bob.id + "/" + brief.id].ends = Date.now() + 2500;
  // A crash right after a rename, or a visit to an older host, leaves the old name behind.
  for (const p of Object.values(data.polls)) p.channel = "general";
  const deleted = make();
  data.polls[bob.id + "/" + deleted.id] = data.polls[key];
  const social = file.replace(".extra", ".social"),
    meta = JSON.parse(fs.readFileSync(social));
  meta.changes[bob.id + "/" + deleted.id] = { deleted: true };
  fs.writeFileSync(social, JSON.stringify(meta));
  fs.writeFileSync(file, JSON.stringify(data));
  const id = path.basename(file, ".extra");
  h = await start(root, { id });
  const back = await join(h, "Eve", eve.key),
    host = await join(h, "Host", owner.key, h.owner);
  const all = (await back.take("polls", (m) => m.all)).polls;
  assert.deepEqual(all[key].mine, [0]);
  assert.equal(all[key].closed, true);
  assert.equal(all[secretKey].voters, 1);
  assert(!all[secretKey].who);
  await state(back, (p) => p.closed, bob.id + "/" + brief.id);
  host.send({ type: "delete", ...ref });
  await back.take("social", (m) => m.meta.changes[key]?.deleted);
  await host.fence();
  assert(!(await find(back, query)).some((p) => p.id === ref.id));
  assert(!has(root, "extra", key));
  assert(!has(root, "extra", deleted.id));
  await h.stop();

  // Hundreds of polls that end together, as after a computer slept, disconnect nobody.
  const many = JSON.parse(fs.readFileSync(file)),
    first = eve.id + "/" + randomUUID(),
    poll = {
      channel: "lobby",
      options: 2,
      many: false,
      anonymous: false,
      closed: false,
      votes: {},
    };
  many.polls = { [first]: { ...poll, created: 1, ends: null } };
  const soon = Date.now() + 3000;
  for (let n = 2; n <= 300; n++)
    many.polls[eve.id + "/" + randomUUID()] = {
      ...poll,
      created: n,
      ends: soon,
    };
  fs.writeFileSync(file, JSON.stringify(many));
  h = await start(root, { id });
  const crowd = [await join(h, "Eve", eve.key), await join(h, "Bob", bob.key)];
  for (const c of crowd) {
    const m = await c.take("polls", (m) => !m.all);
    assert.equal(Object.keys(m.polls).length, 299);
    assert(Object.values(m.polls).every((p) => p.closed));
    await c.fence();
    assert(!c.all.some((m) => ["overflow", "closed"].includes(m.type)));
  }
  // A new poll replaces a finished one, not the older one that still runs.
  const extra = make({ channel: "lobby" });
  crowd[1].send(extra);
  await state(crowd[0], () => true, bob.id + "/" + extra.id);
  assert(has(root, "extra", first));
  assert.equal(
    Object.keys(JSON.parse(fs.readFileSync(file)).polls).length,
    300,
  );
  await h.stop();

  // A damaged file is set aside instead of locking everyone out.
  fs.writeFileSync(file, "{");
  h = await start(root, { id });
  assert.match(h.errors(), /set aside/);
  assert(fs.existsSync(file + ".damaged"));
  await h.stop();
  console.log("Polls, anonymity, permissions, closing and restart passed");
}

async function events() {
  const root = temp();
  let h = await start(root, { title: "Events", port: 47963 });
  const owner = await join(h, "Host", identity(), h.owner),
    bob = await join(h, "Bob"),
    eve = await join(h, "Eve"),
    rita = await join(h, "Rita");
  owner.send({ type: "role", key: rita.id, value: "Reader" });
  owner.send({ type: "channel", key: "voice", value: "War-Room" });
  owner.send({
    type: "perms",
    kind: "voice",
    key: "War-Room",
    send: "Moderator",
  });
  await rita.take("social", (m) => m.meta.perms?.["voice/War-Room"]);
  const make = (over) => ({
    type: "schedule",
    op: "create",
    id: randomUUID(),
    title: "Raid",
    text: "Bring snacks\nand friends",
    start: Date.now() + DAY,
    minutes: 60,
    repeat: "weekly",
    voice: "Lounge",
    zone: "Europe/Prague",
    shifts: [[0, 60]],
    ...over,
  });
  for (const over of [
    { title: "" },
    { title: "x".repeat(81) },
    { text: "x".repeat(1001) },
    { start: Date.now() - DAY },
    { start: Date.now() + 900 * DAY },
    { start: "soon" },
    { minutes: -1 },
    { minutes: 99999 },
    { minutes: 1500, repeat: "daily" },
    { repeat: "yearly" },
    { shifts: [] },
    { shifts: [[0, 5000]] },
    { zone: "x".repeat(65) },
    { voice: "Nowhere" },
    { voice: "War-Room" },
    { id: "nope" },
  ])
    assert(await bob.refused(make(over)), JSON.stringify(over));
  assert.match(await rita.refused(make()), /can't create/);

  const raid = make({ voice: "Lounge" });
  const see = (c, match, id = raid.id) =>
    c
      .take("events", (m) => m.events.some((e) => e.id === id && match(e)))
      .then((m) => m.events.find((e) => e.id === id));
  bob.send(raid);
  let e = await see(eve, () => true);
  assert.equal(e.name, "Bob");
  assert.equal(e.end - e.start, 3600000);
  assert.deepEqual(e.answers, [{ id: bob.id, name: "Bob", answer: "going" }]);
  // Readers can answer, and unknown answers clear.
  const answer = (c, value) =>
    c.send({ type: "schedule", op: "answer", id: raid.id, value });
  answer(rita, "maybe");
  await see(bob, (e) =>
    e.answers.some((a) => a.id === rita.id && a.answer === "maybe"),
  );
  answer(rita, "<script>");
  await see(bob, (e) => e.answers.length === 1);
  answer(rita, "no");
  answer(eve, "going");
  await see(bob, (e) => e.answers.length === 3);
  for (const op of ["edit", "cancel"])
    assert.match(
      await eve.refused({ type: "schedule", op, id: raid.id, title: "Mine" }),
      /Only the creator/,
    );
  // A moderator's edit is logged and keeps the creator's clock.
  owner.send({
    type: "schedule",
    op: "edit",
    id: raid.id,
    voice: "War-Room",
    shifts: [[0, -300]],
    zone: "America/New_York",
  });
  e = await see(owner, (e) => e.voice === "War-Room");
  assert.equal(e.zone, "Europe/Prague");
  assert.equal(e.title, "Raid");
  await owner.take("admin", (m) => m.audit[0]?.action === "event.edit");
  // Everyone else does not even learn that there is a hidden meeting place.
  e = await see(eve, () => true);
  assert(!("voice" in e));
  await eve.fence();
  assert(
    !eve.all.some(
      (m) => m.type === "events" && JSON.stringify(m).includes("War-Room"),
    ),
  );
  // The creator cannot see it either, and editing the name does not clear it.
  bob.send({ type: "schedule", op: "edit", id: raid.id, title: "Big raid" });
  assert.equal(
    (await see(owner, (e) => e.title === "Big raid")).voice,
    "War-Room",
  );
  owner.send({
    type: "renameChannel",
    kind: "voice",
    key: "War-Room",
    value: "Bunker",
  });
  await see(owner, (e) => e.voice === "Bunker");
  owner.send({ type: "perms", kind: "voice", key: "Bunker", send: "Reader" });
  await see(eve, (e) => e.voice === "Bunker");

  // Every change goes to everyone, so nobody can repeat them without limit.
  const before = eve.all.length;
  for (let n = 0; n < 140; n++) answer(rita, n % 2 ? "going" : "maybe");
  await rita.take("error", (m) => /at once/.test(m.message));
  await rita.fence();
  await eve.fence();
  assert(eve.all.slice(before).filter((m) => m.type === "events").length < 60);

  const once = make({ repeat: "none", title: "Once", minutes: 0 });
  delete once.voice;
  eve.send(once);
  await see(bob, () => true, once.id);
  for (let n = 0; n < 9; n++) eve.send(make({ title: "Spam " + n }));
  assert.match(await eve.refused(make()), /up to 10/);
  owner.send({ type: "schedule", op: "cancel", id: raid.id });
  await bob.take("events", (m) => !m.events.some((e) => e.id === raid.id));
  const log = await owner.take(
    "admin",
    (m) => m.audit[0]?.action === "event.cancel",
  );
  assert.equal(log.audit[0].detail, "Big raid");
  await h.stop();

  // Time passes while nobody hosts: single events go, repeats move on.
  const file = path.join(
      root,
      fs.readdirSync(root).find((f) => f.endsWith(".extra")),
    ),
    data = JSON.parse(fs.readFileSync(file)),
    weekly = data.events.find((e) => e.title === "Spam 0"),
    back = 16 * DAY;
  weekly.answers = { [bob.id]: "no", [eve.id]: "going" };
  for (const e of data.events) {
    e.start -= back;
    e.wall -= back;
  }
  fs.writeFileSync(file, JSON.stringify(data));
  h = await start(root, { id: path.basename(file, ".extra") });
  const again = await join(h, "Eve", eve.key);
  const m = await again.take(
    "events",
    (m) => !m.events.some((e) => e.title === "Once") && m.events.length,
  );
  e = m.events.find((e) => e.title === "Spam 0");
  assert.equal(e.start, weekly.start + 21 * DAY);
  assert.deepEqual(
    e.answers.map((a) => a.answer),
    ["going"],
  );
  await h.stop();
  console.log(
    "Events, answers, moderation, hidden channels and repeats passed",
  );
}

async function previousBackup() {
  const id = randomUUID(),
    pass = randomUUID(),
    parts = [
      '{"id":"' + id + '","title":"Old","cert":[1],"key":[2]}',
      "a\n",
      "{}",
      "{}",
    ].map((s) => Buffer.from(s));
  const salt = randomBytes(16),
    iv = randomBytes(12),
    lengths = Buffer.alloc(32);
  parts.forEach((p, i) => lengths.writeBigUInt64BE(BigInt(p.length), 8 * i));
  const header = Buffer.concat([Buffer.from("SUGAR09!"), salt, iv, lengths]),
    key = crypto.scryptSync(pass, salt, 32, {
      N: 65536,
      r: 8,
      p: 1,
      maxmem: 128 * 1024 * 1024,
    }),
    cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(header);
  const file = path.join(temp(), "old.sugarbackup"),
    dest = temp();
  fs.writeFileSync(
    file,
    Buffer.concat([
      header,
      cipher.update(Buffer.concat(parts)),
      cipher.final(),
      cipher.getAuthTag(),
    ]),
  );
  assert.equal(await restore(dest, file, pass), id);
  assert.equal(fs.readdirSync(dest).length, 4);
  console.log("Backups from before voice messages still restore");
}

(async () => {
  await voice();
  await voice("correct horse battery");
  await limits();
  await polls();
  await events();
  await previousBackup();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    for (const child of running) child.kill();
    for (const root of roots) fs.rmSync(root, { recursive: true, force: true });
    setTimeout(() => process.exit(), 300).unref();
  });

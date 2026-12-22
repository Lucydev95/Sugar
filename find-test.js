"use strict";
// History search against the real core: paging, permissions, renames, edits, deletions, big logs.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { rooms, connect } = require("./app/room");
const { randomUUID } = crypto;
const roots = [],
  hosts = [],
  sockets = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const uidOf = (key) =>
  crypto.createHash("sha256").update(key).digest("hex").slice(0, 32);
async function start(root, options) {
  const server = await rooms(root).host(options);
  hosts.push(server);
  server.stop = async () => {
    server.close();
    await server.exited;
  };
  return server;
}
function temp() {
  roots.push(fs.mkdtempSync(path.join(os.tmpdir(), "sugar-find-")));
  return roots.at(-1);
}
async function join(server, name, owner) {
  const all = [];
  let from = 0;
  const key = crypto
    .createHash("sha256")
    .update("k" + name)
    .digest("hex");
  const socket = connect(
    server.invite("127.0.0.1"),
    name,
    (m) => all.push(m),
    () => all.push({ type: "closed" }),
    owner,
    key,
  );
  sockets.push(socket);
  const take = async (type, match = () => true, ms = 9000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(4)) {
      const i = all.findIndex(
        (m, n) => n >= from && m.type === type && match(m),
      );
      if (i >= 0) {
        const [m] = all.splice(i, 1);
        return m;
      }
    }
    throw Error(name + " is missing " + type);
  };
  const c = { ...socket, take, all, id: uidOf(key), name };
  let seq = 0;
  c.once = async (m) => {
    socket.send({ ...m, seq: ++seq });
    return take(m.type, (r) => r.seq === seq);
  };
  // Follows the slices until there is a page or nothing is left.
  c.find = async (m) => {
    const posts = [];
    let cursor,
      slices = 0;
    do {
      const r = await c.once({ type: "search", ...m, cursor });
      assert(!r.error, r.error);
      posts.push(...r.posts);
      cursor = r.cursor;
      slices++;
    } while (cursor != null && (m.all || posts.length < 25));
    return Object.assign(posts, { cursor, slices });
  };
  c.context = async (m) => {
    for (;;) {
      const r = await c.once({ type: "context", ...m });
      if (r.seek != null) m = { ...m, seek: r.seek };
      else if (!r.wait) return r;
    }
  };
  c.say = async (text, channel = "general") => {
    const id = randomUUID();
    socket.send({ type: "chat", channel, text, id });
    const post = await take("post", (p) => p.id === id);
    return post;
  };
  c.welcome = await take("welcome");
  return c;
}
const texts = (list) => list.map((p) => p.text);
const line = (n, extra) => ({
  type: "post",
  id: randomUUID(),
  channel: "general",
  from: uidOf("filler"),
  name: "Filler",
  text: "filler number " + n,
  time: 1700000000000 + n * 1000,
  ...extra,
});

async function behaviour() {
  const root = temp();
  let server = await start(root, { title: "Find", port: 47931 });
  const room = rooms(root).list()[0].id,
    log = path.join(root, room + ".jsonl");
  let a = await join(server, "Ada", server.owner),
    b = await join(server, "Bo");
  assert(a.welcome.features.includes("search"));

  const first = await a.say("the Quick brown Fox"),
    edited = await b.say("secret original words"),
    gone = await b.say("regrettable quokka"),
    pinned = await b.say("pinned draft wording"),
    link = await a.say("see https://example.org/fox");
  await a.say("squad talk fox", "gaming");
  b.send({ type: "edit", from: b.id, id: edited.id, value: "clean words" });
  await a.take("social", (m) =>
    JSON.stringify(m.meta.changes).includes("clean words"),
  );
  // Recent messages: the edit is known, the old text is not found.
  assert.deepEqual(texts(await b.find({ terms: ["clean"] })), ["clean words"]);
  assert.equal((await b.find({ terms: ["original"] })).length, 0);
  assert.equal((await b.find({ terms: ["fox", "QUICK"] })).length, 1);
  assert.equal((await b.find({ terms: ["fox"] })).length, 3);
  assert.deepEqual(texts(await b.find({ terms: ["fox"], channel: "gaming" })), [
    "squad talk fox",
  ]);
  assert.equal((await b.find({ terms: ["fox"], from: b.id })).length, 0);
  assert.deepEqual(
    (await b.find({ link: true })).map((p) => p.id),
    [link.id],
  );
  assert.equal((await b.find({ before: first.time })).length, 0);
  assert.equal(
    (await b.find({ after: first.time, before: first.time + 1 })).at(-1).id,
    first.id,
  );
  // Names and channels count as text, as they do in the inbox.
  assert.equal((await b.find({ terms: ["#gaming", "ada"] })).length, 1);

  a.send({ type: "pin", from: b.id, id: pinned.id });
  b.send({ type: "edit", from: b.id, id: pinned.id, value: "pinned final" });
  a.send({ type: "delete", from: b.id, id: gone.id });
  await b.take("social", (m) => {
    const c = m.meta.changes;
    return (
      c[b.id + "/" + gone.id]?.deleted &&
      c[b.id + "/" + pinned.id]?.edited === "pinned final"
    );
  });

  // Push everything out of the newest 500, faster than one member may post.
  let n = 0;
  while (n < 520) {
    const last = randomUUID();
    for (let i = 0; i < 40; i++, n++)
      for (const c of [a])
        c.send({
          type: "chat",
          channel: "off-topic",
          text: "noise " + n,
          id: i === 39 ? last : randomUUID(),
        });
    await a.take("post", (p) => p.id === last);
  }
  async function check(c, label) {
    assert.deepEqual(
      texts(await c.find({ terms: ["words"] })),
      ["clean words"],
      label + ": edited",
    );
    for (const old of ["original", "secret", "quokka", "draft"])
      assert.equal(
        (await c.find({ terms: [old] })).length,
        0,
        label + ": " + old,
      );
    assert.deepEqual(texts(await c.find({ terms: ["pinned"] })), [
      "pinned final",
    ]);
    const around = await c.context({ from: b.id, id: edited.id });
    assert.deepEqual(
      texts(around.posts),
      [
        "the Quick brown Fox",
        "clean words",
        "pinned final",
        "see https://example.org/fox",
      ],
      label + ": context",
    );
    assert.equal(around.posts[1].edited, true);
    assert(around.older == null);
    assert.equal((await c.context({ from: b.id, id: gone.id })).gone, true);
    assert(!JSON.stringify(c.all).includes("secret original"), label);
  }
  await check(b, "live");
  const meta = () =>
    JSON.parse(fs.readFileSync(path.join(root, room + ".social")));
  assert.equal(fs.readFileSync(log, "utf8").match(/"type":"edit"/g).length, 1);
  // The pin is removed much later. Its edit has to stay.
  b.all.length = 0;
  a.send({ type: "pin", from: b.id, id: pinned.id });
  await b.take(
    "social",
    (m) => !m.meta.changes[b.id + "/" + pinned.id]?.pinned,
  );
  assert.equal(meta().changes[b.id + "/" + edited.id], undefined);
  await check(b, "after unpin");
  await server.stop();
  server = await start(root, { id: room });
  a = await join(server, "Ada", server.owner);
  b = await join(server, "Bo");
  assert.equal(b.welcome.history.length, 500);
  assert(b.welcome.history.every((p) => p.type === "post"));
  await check(b, "restart");
  console.log("Search, filters, edits, deletions and pins passed");

  // Paging both ways reaches every message exactly once.
  const noise = await b.find({ terms: ["noise"], all: true });
  assert.equal(noise.length, 520);
  assert.deepEqual(
    texts(noise),
    Array.from({ length: 520 }, (_, i) => "noise " + (519 - i)),
  );
  const hit = noise[260],
    around = await b.context(hit);
  let list = around.posts,
    { older, newer } = around;
  assert.equal(list.length, 25);
  assert.equal(list[12].id, hit.id);
  while (older != null) {
    const r = await b.context({ channel: "off-topic", before: older });
    list = [...r.posts, ...list];
    older = r.older;
  }
  while (newer != null) {
    const r = await b.context({ channel: "off-topic", after: newer });
    list.push(...r.posts);
    newer = r.newer;
  }
  assert.deepEqual(texts(list), texts(noise).reverse());
  console.log("Paging in both directions passed");

  // Renames, removals and a new channel that reuses the old name.
  const admin = (m) => {
    a.send(m);
    return a.take("admin");
  };
  await admin({
    type: "renameChannel",
    kind: "text",
    key: "gaming",
    value: "play",
  });
  assert.equal((await b.find({ terms: ["squad"] }))[0].channel, "play");
  a.send({ type: "channel", key: "text", value: "gaming" });
  await b.take("social", (m) => m.meta.text.includes("gaming"));
  await a.say("new gaming fox", "gaming");
  assert.deepEqual(
    (await b.find({ terms: ["fox"] })).map((p) => p.channel),
    ["gaming", "general", "play", "general"].sort(
      (x, y) =>
        ["gaming", "play", "general"].indexOf(x) -
        ["gaming", "play", "general"].indexOf(y),
    ),
  );
  // Hidden channels do not exist for people below the level.
  await admin({
    type: "perms",
    kind: "text",
    key: "play",
    view: "Moderator",
    send: "Moderator",
  });
  await b.take("social", (m) => !m.meta.text.includes("play"));
  const squad = (await a.find({ terms: ["squad"] }))[0];
  assert.equal(squad.channel, "play");
  assert.equal((await b.find({ terms: ["squad"] })).length, 0);
  assert.equal((await b.find({ channel: "play" })).length, 0);
  assert.equal((await b.context(squad)).gone, true);
  assert.equal(
    (await b.context({ from: squad.from, id: squad.id })).gone,
    true,
  );
  for (const side of ["before", "after"]) {
    const r = await b.context({ channel: "play", [side]: squad.at });
    assert.equal(r.posts.length, 0);
  }
  await admin({ type: "deleteChannel", kind: "text", key: "play" });
  a.send({ type: "channel", key: "text", value: "play" });
  await b.take("social", (m) => m.meta.text.includes("play"));
  assert.equal((await a.find({ terms: ["squad"] })).length, 0);
  assert.equal((await b.find({ channel: "play" })).length, 0);
  console.log("Renames, hidden channels and removals passed");

  // Announcements: the host marks them only for moderators and the owner.
  assert.equal((await a.say("hey @everyone, ready?")).all, true);
  assert.equal((await a.say("mail me@everyone.org")).all, undefined);
  const forged = randomUUID();
  b.send({
    type: "chat",
    channel: "general",
    text: "@everyone",
    id: forged,
    all: true,
  });
  assert.equal((await a.take("post", (p) => p.id === forged)).all, undefined);

  // Hostile input. The connection has to survive all of it.
  for (const m of [
    { terms: "x" },
    { terms: [1] },
    { terms: Array(9).fill("a") },
    { terms: ["x".repeat(101)] },
    { cursor: -1 },
    { cursor: 1e15 },
    { cursor: 3, terms: ["fox"] },
    { after: "yesterday", before: {}, from: [], channel: 7 },
  ])
    assert.equal((await b.once({ type: "search", ...m })).type, "search");
  for (const m of [
    {},
    { from: "x", id: "y" },
    { from: {}, id: [], at: 7 },
    { before: 1e14 },
    { after: 1e14, channel: "general" },
    { after: 11, channel: "general" },
    { from: edited.from, id: edited.id, at: 4 },
  ])
    assert.equal((await b.once({ type: "context", ...m })).type, "context");
  // Only the newest of many quick searches has to be answered.
  for (let i = 0; i < 60; i++)
    b.send({
      type: "search",
      seq: 9000 + i,
      terms: ["fox"],
      channel: "nowhere",
    });
  await b.take("search", (m) => m.seq === 9059);
  assert(b.all.filter((m) => m.seq >= 9000).length < 59);
  assert(!b.all.some((m) => m.type === "closed"));
  assert((await b.find({ terms: ["fox"] })).length);

  // Damaged lines do not end the search.
  await server.stop();
  fs.appendFileSync(log, '{"type":"post","id\n\n\0\0\n');
  server = await start(root, { id: room });
  b = await join(server, "Bo");
  assert.equal((await b.find({ terms: ["quick"] })).length, 1);
  await server.stop();
  console.log("Announcements, hostile requests and damaged lines passed");
}

async function large(encrypted, count = 150000) {
  const root = temp(),
    pass = encrypted ? "a long test passphrase" : undefined;
  let server = await start(root, {
    title: "Big",
    port: 47932,
    passphrase: pass,
  });
  await server.stop();
  const room = rooms(root).list()[0].id;
  let seal = (text) => text;
  if (encrypted) {
    const { vault } = JSON.parse(
        fs.readFileSync(path.join(root, room + ".json")),
      ),
      key = crypto.pbkdf2Sync(
        pass,
        Buffer.from(vault.salt, "base64"),
        600000,
        32,
        "sha256",
      );
    seal = (text) => {
      const iv = crypto.randomBytes(12),
        c = crypto.createCipheriv("aes-256-gcm", key, iv);
      c.setAAD(Buffer.from("post"));
      return Buffer.concat([
        iv,
        c.update(text),
        c.final(),
        c.getAuthTag(),
      ]).toString("base64");
    };
  }
  const file = fs.createWriteStream(path.join(root, room + ".jsonl"));
  const needle = line(5, { text: "the needle in the haystack" });
  for (let n = 0; n < count; n++) {
    const m =
      n === 5 ? needle : line(n, n % 1000 ? {} : { text: "thousand " + n });
    m.text += " with a sentence of ordinary length behind it";
    if (!file.write(seal(JSON.stringify(m)) + "\n"))
      await new Promise((ok) => file.once("drain", ok));
  }
  file.write(
    seal(
      JSON.stringify({
        type: "edit",
        from: needle.from,
        id: needle.id,
        text: "a pin in the hay",
      }),
    ) + "\n",
  );
  await new Promise((ok) => file.end(ok));
  server = await start(root, { id: room, passphrase: pass });
  const a = await join(server, "Ada", server.owner),
    b = await join(server, "Bo");
  const time = async (fn) => {
    const from = performance.now(),
      value = await fn();
    return [Math.round(performance.now() - from), value];
  };
  const [page, recent] = await time(() => b.find({ terms: ["filler"] }));
  assert.equal(recent.length, 25);
  // Chat stays quick for others during a full scan.
  let busy = true,
    slowest = 0;
  const chat = (async () => {
    while (busy) {
      const [ms] = await time(() => a.say("still here"));
      slowest = Math.max(slowest, ms);
      await wait(25);
    }
  })();
  const [full, old] = await time(() => b.find({ terms: ["pin", "hay"] }));
  const [again, none] = await time(() => b.find({ terms: ["needle"] }));
  busy = false;
  await chat;
  assert.deepEqual(texts(old), ["a pin in the hay"]);
  assert.equal(none.length, 0);
  assert.equal(
    (await b.find({ terms: ["thousand"], all: true })).length,
    count / 1000,
  );
  const [seek, around] = await time(() =>
    b.context({ from: needle.from, id: needle.id }),
  );
  assert.equal(around.posts[5].text, "a pin in the hay");
  assert.equal(around.posts.length, 5 + 13);
  const [direct] = await time(() => b.context(old[0]));
  // A date range in the past ends early instead of reading everything.
  const [range, dated] = await time(() =>
    b.find({
      after: 1700000000000 + (count - 600) * 1000,
      before: 1700000000000 + (count - 590) * 1000,
    }),
  );
  assert.equal(dated.length, 10);
  const status = "/proc/" + server.child.pid + "/status";
  const memory = fs.existsSync(status)
    ? Math.round(
        /VmHWM:\s+(\d+)/.exec(fs.readFileSync(status, "utf8"))?.[1] / 1024,
      ) + " MB"
    : "not measured";
  assert(slowest < 1500, "chat waited " + slowest + " ms");
  // Generous limits, because test machines are busy. The real times are printed.
  assert(full < 20000 && page < 3000 && direct < 3000);
  console.log(
    `${count} ${encrypted ? "encrypted" : "plain"} messages: first page ${page} ms, full scan ${full} ms (${old.slices} slices), repeat ${again} ms, find by ID ${seek} ms, open result ${direct} ms, date range ${range} ms, slowest chat meanwhile ${slowest} ms, peak memory ${memory}`,
  );
  await server.stop();
}
(async () => {
  await behaviour();
  await large(false);
  await large(true);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const s of sockets) s.close();
    for (const h of hosts) h.close();
    await wait(200);
    for (const r of roots) fs.rmSync(r, { recursive: true, force: true });
  });

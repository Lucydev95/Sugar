"use strict";
// Shared emojis and reactions against the real core: ownership, limits and hostile input.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  tls = require("node:tls"),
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
  roots.push(fs.mkdtempSync(path.join(os.tmpdir(), "sugar-emoji-")));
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
    any: box.take,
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
async function say(c, channel, text, direct = []) {
  const id = randomUUID();
  c.send({ type: "chat", id, channel, text, direct });
  await c.take("post", (m) => m.id === id);
  return { id, from: c.id };
}
const u24 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255];
// An animated WebP header of a given size, followed by padding.
function picture(w, h, size = 60) {
  const b = Buffer.alloc(size);
  b.write("RIFF", 0);
  b.writeUInt32LE(size - 8, 4);
  b.write("WEBPVP8X", 8);
  b.writeUInt32LE(10, 16);
  b[20] = 0x12;
  b.set([...u24(w - 1), ...u24(h - 1)], 24);
  return "data:image/webp;base64," + b.toString("base64");
}
const small = picture(96, 96);

async function main() {
  const root = temp();
  let h = await start(root, { title: "Emojis", port: 47970 });
  const keys = [identity(), identity(), identity(), identity(), identity()];
  const owner = await join(h.link(), "Host", { owner: h.owner, key: keys[0] }),
    mod = await join(h.link(), "Mod", { key: keys[1] }),
    ann = await join(h.link(), "Ann", { key: keys[2] }),
    bob = await join(h.link(), "Bob", { key: keys[3] }),
    reader = await join(h.link(), "Reader", { key: keys[4] });
  assert(owner.welcome.features.includes("emoji"));
  await owner.ask({ type: "role", key: mod.id, value: "Moderator" });
  await owner.ask({ type: "role", key: reader.id, value: "Reader" });
  // The next room update that a change causes, as another member sees it.
  let assets = {};
  const next = async () => {
    const { meta } = await bob.take("social");
    assert(!("assets" in meta), "only changes are sent");
    assets = { ...assets, ...meta.assetChanges };
    for (const k in assets) assets[k] ?? delete assets[k];
    return { ...meta, assets };
  };
  const change = (from, m) => {
    from.send(m);
    return next();
  };
  await bob.take("social");
  await bob.take("social");
  const asset = (key, value = small, kind = "emoji") => ({
    type: "asset",
    key,
    kind,
    value,
  });

  // Uploads record who added them, never who the client says.
  let meta = await change(ann, { ...asset("cat"), by: bob.id, name: "Bob" });
  assert.equal(meta.assets.cat.by, ann.id);
  assert.equal(meta.assets.cat.name, "Ann");
  assert.equal(meta.assets.cat.src, small);
  for (const m of [
    asset("cat"),
    asset("a b"),
    asset(""),
    asset("x".repeat(29)),
    asset("ok", small, "script"),
    asset("ok", ""),
    asset("ok", "https://example.org/a.gif"),
    asset("ok", "data:text/html;base64,AAAA"),
    asset("ok", "data:image/svg+xml;base64,AAAA"),
    asset("ok", 'data:image/gif;base64,AAAA");x:url("'),
    asset("ok", "data:image/webp;base64,AAAA"),
    asset("ok", picture(16384, 16384)),
    asset("ok", picture(96, 1025)),
    asset("ok", picture(96, 96, 66000)),
    asset("ok", { length: 5 }),
    { type: "asset" },
  ])
    assert.match(
      await ann.refused(m),
      /^[A-Z].+/,
      JSON.stringify(m).slice(0, 90),
    );
  await reader.refused(asset("mine"));
  const gif =
    "data:image/gif;base64," +
    Buffer.from("GIF89a\x60\0\x60\0" + "\0".repeat(40), "latin1").toString(
      "base64",
    );
  meta = await change(bob, asset("party", gif, "gif"));
  assert.equal(meta.assets.party.kind, "gif");
  console.log("Uploads, recorded uploader and refused pictures passed");

  // Rename and delete: your own, or anything as a moderator.
  for (const m of [
    { type: "assetDelete", key: "cat" },
    { type: "assetRename", key: "cat", value: "dog" },
    { type: "assetDelete", key: "missing" },
    { type: "assetDelete", key: "__proto__" },
    { type: "assetDelete" },
  ])
    await bob.refused(m);
  await reader.refused({ type: "assetDelete", key: "cat" });
  for (const value of ["party", "a b", "", "x".repeat(29), 5])
    await ann.refused({ type: "assetRename", key: "cat", value });
  const post = await say(owner, "general", "hello :cat:");
  const react = (from, value) => ({
    type: "react",
    id: post.id,
    from: post.from,
    value,
  });
  const reactions = (m) =>
    m.changes[post.from + "/" + post.id]?.reactions || {};
  meta = await change(ann, react(ann, ":cat:"));
  assert.deepEqual(reactions(meta), { ":cat:": { [ann.id]: true } });
  const other = await say(owner, "general", "pinned without reactions");
  await bob.take("post", (m) => m.id === other.id);
  await change(mod, { type: "pin", id: other.id, from: other.from });
  meta = await change(ann, { type: "assetRename", key: "cat", value: "kitty" });
  assert(!("reactions" in meta.changes[other.from + "/" + other.id]));
  assert(!meta.assets.cat && meta.assets.kitty.by === ann.id);
  assert.deepEqual(reactions(meta), { ":kitty:": { [ann.id]: true } });
  let admin = await mod.ask({
    type: "assetRename",
    key: "kitty",
    value: "cat2",
  });
  assert.equal(admin.audit[0].action, "emoji.rename");
  assert.equal(admin.audit[0].actor, mod.id);
  meta = await next();
  const before = admin.audit.length;
  meta = await change(ann, { type: "assetRename", key: "cat2", value: "cat" });
  admin = await mod.ask({ type: "assetDelete", key: "party" });
  meta = await next();
  assert(!meta.assets.party);
  // Ann's own rename left no entry.
  assert.equal(admin.audit.length, before + 1);
  assert.deepEqual(
    [admin.audit[0].action, admin.audit[0].targetName, admin.audit[0].detail],
    ["emoji.delete", "party", "Bob"],
  );
  console.log(
    "Ownership, moderation, activity log and renamed reactions passed",
  );

  // Reactions: one validated emoji each, a bounded number, and always removable.
  for (const value of ["🦄", "👩🏽‍💻", "🇩🇰", "1️⃣", "❤️"]) {
    meta = await change(ann, react(ann, value));
    assert.equal(reactions(meta)[value][ann.id], true, value);
  }
  for (const value of [
    "",
    "x",
    "👍👍",
    ":nope:",
    ":gg:",
    "<img>",
    "🔥".repeat(50),
    "constructor",
    7,
    null,
  ])
    ann.send(react(ann, value));
  reader.send(react(reader, "👍"));
  meta = await change(bob, react(bob, "🔥"));
  assert.deepEqual(
    Object.keys(reactions(meta)).sort(),
    [":cat:", "🦄", "👩🏽‍💻", "🇩🇰", "1️⃣", "❤️", "🔥"].sort(),
  );
  meta = await change(bob, react(bob, "🔥"));
  assert(
    !("🔥" in reactions(meta)),
    "an unused reaction leaves nothing behind",
  );
  for (let n = 0; n < 30; n++)
    bob.send(react(bob, String.fromCodePoint(0x1f600 + n)));
  bob.send({ type: "recover", ...post });
  await bob.take("post");
  await bob.take("post");
  meta = await change(owner, { type: "pin", ...post });
  while (!meta.changes[post.from + "/" + post.id].pinned) meta = await next();
  assert.equal(Object.keys(reactions(meta)).length, 20);
  // The emoji goes away, the reaction stays readable and can be taken back.
  await change(ann, { type: "assetDelete", key: "cat" });
  mod.send(react(mod, ":cat:"));
  meta = await change(ann, react(ann, ":cat:"));
  assert(!(":cat:" in reactions(meta)));
  console.log("Reaction format, limits and removal passed");

  // An older version still gets the whole library with every change to it.
  const old = tls.connect({
    host: "127.0.0.1",
    port: h.port,
    rejectUnauthorized: false,
  });
  const seen = mailbox("Old");
  createInterface({ input: old }).on("line", (l) => seen.push(JSON.parse(l)));
  old.write(
    JSON.stringify({ secret: h.secret, name: "Old", slim: true }) + "\n",
  );
  await seen.take((m) => m.type === "welcome");
  await change(ann, asset("one"));
  await change(ann, asset("two"));
  const whole = await seen.take((m) => m.meta?.assets?.two);
  assert(whole.meta.assets.one && !whole.meta.assetChanges);
  old.destroy();
  console.log(
    "Changes only for new versions, whole library for old ones passed",
  );

  // A full library refuses more, still lets chat work, and deleting frees it.
  const big = picture(256, 256, 65000);
  let count = 0;
  for (; count < 90; count++) {
    owner.send(asset("big" + count, big, "sticker"));
    const got = await owner.any(
      (m) => m.type === "error" || m.meta?.assetChanges?.["big" + count],
    );
    if (got.type === "error") break;
  }
  assert(count > 60 && count < 72, "filled with " + count);
  await owner.refused(asset("more", big));
  owner.send({ type: "assetDelete", key: "big0" });
  await owner.take("social", (m) => m.meta.assetChanges?.big0 === null);
  owner.send(asset("more", big));
  await owner.take("social", (m) => m.meta.assetChanges?.more);
  await h.stop();
  const id = fs
    .readdirSync(root)
    .find((f) => f.endsWith(".social"))
    .slice(0, -7);
  h = await start(root, { id });
  const again = await join(h.link(), "Ann", { key: keys[2] });
  assert(again.welcome.meta.assets.more && !again.welcome.meta.assets.big0);
  assert.equal(again.welcome.meta.assets.more.by, owner.id);
  await h.stop();
  console.log("Full storage, freed space and restart passed");
}
const limit = setTimeout(() => {
  console.error("Timed out");
  running.forEach((c) => c.kill());
  process.exit(1);
}, 60000);
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(limit);
    running.forEach((c) => c.kill());
    for (const r of roots) fs.rmSync(r, { recursive: true, force: true });
  });

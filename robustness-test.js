"use strict";
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  net = require("node:net"),
  assert = require("node:assert/strict"),
  { randomUUID, createHash } = require("node:crypto");
const { rooms, connect } = require("./app/room"),
  { dialogAction } = require("./app/archive"),
  { transfer } = require("./app/storage");
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sugar-robust-"));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const hosts = [];
async function boot(db, options) {
  const h = await db.host(options);
  hosts.push(h);
  return h;
}
function stop(h) {
  return new Promise((ok) => {
    h.child.once("exit", ok);
    h.close();
  });
}
function join(invite, name, { owner, password } = {}) {
  const messages = [];
  const socket = connect(
    invite,
    name,
    (m) => messages.push(m),
    () => messages.push({ type: "closed" }),
    owner,
    createHash("sha256").update(name).digest("hex"),
    password,
  );
  return {
    ...socket,
    messages,
    async take(type, match = () => true) {
      for (let i = 0; i < 500; i++) {
        const at = messages.findIndex((m) => m.type === type && match(m));
        if (at >= 0) return messages.splice(at, 1)[0];
        await wait(20);
      }
      throw Error("Missing " + type + " for " + name);
    },
  };
}
const chat = (text, id = randomUUID()) => ({
  type: "chat",
  channel: "general",
  id,
  text,
});

async function damagedHistory(passphrase) {
  const root = temp(),
    db = rooms(root);
  let h = await boot(db, { title: "Torn", port: 0, passphrase });
  let a = join(h.invite("127.0.0.1"), "Host", { owner: h.owner });
  await a.take("welcome");
  for (const text of ["first", "cut off"]) {
    a.send(chat(text));
    await a.take("post");
  }
  await stop(h);
  const { id } = db.list()[0],
    log = path.join(root, id + ".jsonl");
  fs.truncateSync(log, fs.statSync(log).size - 20);
  h = await boot(db, { id, passphrase });
  a = join(h.invite("127.0.0.1"), "Host", { owner: h.owner });
  await a.take("welcome");
  a.send(chat("after"));
  await a.take("post");
  await stop(h);
  h = await boot(db, { id, passphrase });
  a = join(h.invite("127.0.0.1"), "Host", { owner: h.owner });
  const { history } = await a.take("welcome");
  assert.deepEqual(
    history.map((p) => p.text),
    ["first", "after"],
  );
  await stop(h);
}

async function silentConnection() {
  const h = await boot(rooms(temp()), { title: "Ghost", port: 0 });
  const invite = h.invite("127.0.0.1"),
    port = Number(/:(\d+)\//.exec(invite)[1]);
  // A link that stops carrying data and never reports a close to the host.
  let frozen = false;
  const upstream = [];
  const proxy = net
    .createServer((x) => {
      const y = net.connect(port, "127.0.0.1");
      upstream.push(y);
      x.on("data", (d) => frozen || y.write(d));
      y.on("data", (d) => frozen || x.write(d));
      for (const s of [x, y]) s.on("error", () => {});
    })
    .listen(0, "127.0.0.1");
  await new Promise((ok) => proxy.once("listening", ok));
  const host = join(invite, "Host", { owner: h.owner });
  await host.take("welcome");
  const old = join(invite.replace(":" + port, ":" + proxy.address().port), "B");
  const { id } = await old.take("welcome");
  frozen = true;
  old.close();
  const back = join(invite, "B");
  assert.equal((await back.take("welcome")).id, id);
  // The old connection's cleanup must not remove the new one.
  await wait(2500);
  host.messages.length = 0;
  back.send(chat("still here"));
  await host.take("post");
  host.send({ type: "voice", active: false });
  assert.equal((await host.take("users")).users.length, 2);
  // A connection that still works is told why it ended.
  const second = join(invite, "B");
  await second.take("welcome");
  await back.take("replaced");
  await back.take("closed");
  for (const s of upstream) s.destroy();
  proxy.close();
  await stop(h);
}

async function busyPassword() {
  const password = randomUUID();
  const h = await boot(rooms(temp()), { title: "Busy", port: 0, password });
  const guests = [...Array(8)].map((_, i) =>
    join(h.invite("127.0.0.1"), "Guest" + i, { password }),
  );
  await Promise.all(guests.map((g) => g.take("welcome")));
  await stop(h);
}

async function fullArtwork() {
  const h = await boot(rooms(temp()), { title: "Full", port: 0 });
  const a = join(h.invite("127.0.0.1"), "Host", { owner: h.owner });
  const { id: from } = await a.take("welcome");
  const spaced = chat("spaced", " " + randomUUID());
  a.send(spaced);
  const post = chat("remove me");
  a.send(post);
  // The malformed id was refused, so this is the first post.
  assert.equal((await a.take("post")).id, post.id);
  const value =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABA" +
    "A".repeat(86000);
  let full = false;
  for (let i = 0; i < 80 && !full; i++) {
    a.send({ type: "asset", key: "a" + i, kind: "emoji", value });
    while (!a.messages.some((m) => ["social", "error"].includes(m.type)))
      await wait(5);
    full = a.messages.some((m) => m.type === "error");
    a.messages.length = 0;
  }
  assert(full);
  a.send({ type: "react", from, id: post.id, value: "🔥" });
  await a.take("social");
  a.send({ type: "delete", from, id: post.id });
  const { meta } = await a.take("social");
  assert.equal(meta.changes[from + "/" + post.id].deleted, true);
  await stop(h);
}

async function files() {
  const root = temp(),
    db = rooms(root);
  await stop(await boot(db, { title: "Backup", port: 0 }));
  const file = path.join(temp(), "room.sugarbackup");
  const save = { showSaveDialog: async () => ({ filePath: file }) };
  const job = { id: db.list()[0].id, pass: randomUUID() };
  await dialogAction(root, null, save, job);
  const before = fs.readFileSync(file);
  await dialogAction(root, null, save, job);
  assert.notDeepEqual(fs.readFileSync(file), before);

  const out = temp();
  let suggested;
  const dialog = {
    showSaveDialog: async (_, { defaultPath }) => {
      suggested = defaultPath;
      return { filePath: path.join(out, defaultPath) };
    },
  };
  const ids = [];
  for (let i = 0; i < 2; i++)
    ids.push(
      await transfer(null, dialog, { op: "save", name: "image.png", size: 1 }),
    );
  for (const [i, id] of ids.entries()) {
    const chunk = Uint8Array.of(65 + i).buffer;
    await transfer(null, dialog, { op: "write", id, chunk });
    assert(await transfer(null, dialog, { op: "finish", id }));
  }
  assert.deepEqual(
    fs
      .readdirSync(out)
      .map((f) => fs.readFileSync(path.join(out, f), "utf8"))
      .sort(),
    ["A", "B"],
  );
  for (const [name, expected] of [
    ["отчёт.pdf", "Sugar-отчёт.pdf"],
    ["../a\\b\u202e.txt", "Sugar-.._a_b_.txt"],
  ]) {
    const id = await transfer(null, dialog, { op: "save", name, size: 1 });
    assert.equal(suggested, expected);
    await transfer(null, dialog, { op: "cancel", id });
  }
  const id = await transfer(null, dialog, {
    op: "save",
    name: "界".repeat(300),
    size: 1,
  });
  assert(Buffer.byteLength(suggested) < 255);
  await transfer(null, dialog, { op: "cancel", id });
}

Promise.all([
  damagedHistory(),
  damagedHistory(randomUUID()),
  silentConnection(),
  busyPassword(),
  fullArtwork(),
  files(),
])
  .then(() =>
    console.log(
      "Damaged history, dead connections, busy password checks, full artwork, repeated backups and file names passed",
    ),
  )
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => hosts.forEach((h) => h.close()));

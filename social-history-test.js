const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs"),
  { randomUUID } = require("node:crypto");
const { rooms, connect } = require("./app/room");
const root = fs.mkdtempSync(path.resolve("history-")),
  db = rooms(root);
let server;
function open(who, owner) {
  const events = [];
  const socket = connect(
    server.invite("127.0.0.1"),
    who,
    (m) => events.push(m),
    () => events.push({ type: "gone" }),
    owner,
    who.repeat(64),
  );
  const take = async (type, condition = () => true) => {
    for (let n = 0; n < 200; n++) {
      const i = events.findIndex((m) => m.type === type && condition(m));
      if (i >= 0) return events.splice(i, 1)[0];
      await new Promise((r) => setTimeout(r, 25));
    }
    throw Error("Missing " + type);
  };
  return { ...socket, take };
}
(async () => {
  server = await db.host({ title: "History", port: 47891 });
  const a = open("A", server.owner),
    b = open("B"),
    c = open("C");
  const owner = (await a.take("welcome")).id,
    guest = (await b.take("welcome")).id,
    other = (await c.take("welcome")).id;
  const id = randomUUID(),
    post = { from: owner, id };
  a.send({ type: "chat", channel: "general", text: "keep", id });
  await c.take("post");
  b.send({ type: "edit", ...post, value: "no" });
  b.send({ type: "pin", ...post });
  b.send({ type: "role", key: guest, value: "Moderator" });
  b.send({ type: "react", ...post, value: "🔥" });
  const before = (await a.take("social")).meta;
  const key = owner + "/" + id;
  assert(
    !before.changes[key].edited &&
      !before.changes[key].pinned &&
      !before.roles[guest] &&
      before.changes[key].reactions["🔥"][guest],
  );
  a.send({ type: "role", key: guest, value: "Moderator" });
  await b.take("social", (m) => m.meta.roles[guest] === "Moderator");
  b.send({ type: "channel", key: "text", value: "squad" });
  b.send({ type: "pin", ...post });
  await c.take("social", (m) => m.meta.changes[key].pinned);
  a.send({ type: "edit", ...post, value: "new" });
  await c.take("social", (m) => m.meta.changes[key].edited === "new");
  const remove = { id: randomUUID(), from: other },
    removed = other + "/" + remove.id;
  c.send({ type: "chat", channel: "general", text: "remove", id: remove.id });
  await a.take("post", (m) => m.id === remove.id);
  b.send({ type: "delete", ...remove });
  b.send({ type: "pin", ...remove });
  await a.take("social", (m) => m.meta.changes[removed]?.pinned);
  a.send({ type: "delete", ...remove });
  const after = await b.take("social", (m) => m.meta.changes[removed]?.deleted);
  assert.deepEqual(after.meta.changes[removed], { deleted: true });
  server.close();
  await a.take("gone");
  const room = db.list()[0].id;
  server = await db.host({ id: room });
  const probe = open("D"),
    welcome = await probe.take("welcome");
  assert(!welcome.history.some((m) => m.id === remove.id));
  assert(welcome.history.some((m) => m.id === id));
  server.close();
  await probe.take("gone");
  console.log(
    "Moderator delete rejected, owner delete removed pin and survived restart",
  );
  fs.appendFileSync(
    path.join(root, room + ".jsonl"),
    Array.from(
      { length: 501 },
      (_, n) =>
        JSON.stringify({
          type: "post",
          id: randomUUID(),
          channel: "general",
          from: other,
          name: "C",
          text: "post " + n,
          time: Date.now(),
        }) + "\n",
    ).join(""),
  );
  server = await db.host({ id: room });
  const fresh = open("B"),
    m = await fresh.take("welcome");
  assert.equal(m.id, guest);
  assert.equal(m.history.length, 500);
  assert(!m.history.some((p) => p.id === id));
  assert.equal(m.meta.roles[guest], "Moderator");
  assert(m.meta.text.includes("squad"));
  assert.equal(m.meta.changes[key].snapshot.text, "keep");
  assert.equal(m.meta.changes[key].edited, "new");
  fresh.send({ type: "pin", ...post });
  await fresh.take(
    "social",
    (m) => !m.meta.changes[key].pinned && !m.meta.changes[key].snapshot,
  );
  console.log(
    "Unauthorized edit, pin and promotion rejected. Moderator, channel, edited pin beyond 500, restart and unpin passed.",
  );
  fresh.close();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server?.close());

"use strict";
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  { randomUUID } = require("node:crypto");
const { rooms, connect } = require("./app/room"),
  { save, restore } = require("./app/archive");
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sugar8-"));
const root = temp(),
  dest = temp(),
  db = rooms(root),
  other = rooms(dest);
const password = randomUUID(),
  passphrase = randomUUID(),
  backup = randomUUID();
let host;
function guest(invite, password) {
  const messages = [];
  const socket = connect(
    invite,
    "Guest",
    (m) => messages.push(m),
    () => messages.push({ type: "closed" }),
    undefined,
    undefined,
    password,
  );
  return {
    ...socket,
    async take(type) {
      for (let i = 0; i < 350; i++) {
        const m = messages.find((x) => x.type === type);
        if (m) return m;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw Error("Missing " + type);
    },
  };
}
async function stop() {
  const h = host;
  host = null;
  await new Promise((ok) => {
    h.child.once("exit", ok);
    h.close();
  });
}
(async () => {
  host = await db.host({
    title: "Secret clubhouse",
    port: 47908,
    password,
    passphrase,
  });
  const { id, protected: locked, encrypted } = db.list()[0];
  assert(locked && encrypted);
  const invite = host.invite("127.0.0.1");
  await guest(invite, "bad").take("denied");
  const session = guest(invite, password);
  await session.take("welcome");
  const t = await host.ticket(2);
  const link = invite.slice(0, -64) + t;
  const live = guest(link, password);
  await live.take("welcome");
  await new Promise((ok) => setTimeout(ok, 2110));
  await guest(link, password).take("closed");
  const text = randomUUID(),
    edit = randomUUID(),
    msg = randomUUID();
  live.send({ type: "chat", channel: "general", text, id: msg });
  const post = await session.take("post");
  assert.equal(post.text, text);
  live.send({ type: "edit", id: msg, from: post.from, value: edit });
  const change = await session.take("social");
  assert.equal(change.meta.changes[post.from + "/" + msg].edited, edit);
  await stop();
  for (const file of fs.readdirSync(root))
    for (const secret of [password, passphrase, text, edit])
      assert(!fs.readFileSync(path.join(root, file)).includes(secret));
  await assert.rejects(db.host({ id, passphrase: "not the right key" }));
  const file = path.join(temp(), "transfer.sugarbackup");
  await save(root, id, file, backup);
  await assert.rejects(save(root, id, file, backup));
  await assert.rejects(restore(dest, file, password));
  assert.deepEqual(other.list(), []);
  const corrupt = file + ".bad",
    buf = fs.readFileSync(file);
  buf[100] ^= 1;
  fs.writeFileSync(corrupt, buf);
  await assert.rejects(restore(dest, corrupt, backup));
  assert.deepEqual(fs.readdirSync(dest), []);
  assert.equal(await restore(dest, file, backup), id);
  await assert.rejects(restore(dest, file, backup));
  host = await other.host({ id, passphrase });
  const moved = host.invite("127.0.0.1");
  assert.notEqual(moved, invite);
  assert.equal(invite.split("/")[3], moved.split("/")[3]);
  await guest(invite, password).take("closed");
  const welcome = await guest(moved, password).take("welcome");
  assert.equal(welcome.history[0].text, text);
  assert.equal(welcome.meta.changes[post.from + "/" + msg].edited, edit);
  console.log(
    "Passwords, expiry, live session, encrypted chat and edits, backup integrity, duplicate refusal and migration passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => host?.close());

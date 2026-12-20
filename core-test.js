const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { rooms, connect } = require("./app/room");
const { randomUUID } = require("node:crypto");
const db = rooms(fs.mkdtempSync(path.resolve("fixture-")));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function client(invite, name, owner) {
  const events = [];
  const socket = connect(
    invite,
    name,
    (m) => events.push(m),
    () => events.push({ type: "close" }),
    owner,
  );
  async function take(type) {
    for (let n = 0; n < 250; n++) {
      const j = events.findIndex((e) => e.type === type);
      if (j >= 0) return events.splice(j, 1)[0];
      await wait(20);
    }
    throw Error("Missing event " + type);
  }
  return { ...socket, take };
}
(async () => {
  const h = await db.host({ title: "Fixture", port: 47837 });
  let host = h;
  try {
    const invite = h.invite("127.0.0.1");
    const bad = await client(
      invite.replace(/\/[A-F0-9]{64}\//, "/" + "0".repeat(64) + "/"),
      "Bad",
    );
    await bad.take("close");
    const a = await client(invite, "A", h.owner),
      b = await client(invite, "B");
    const uid = (await a.take("welcome")).id,
      other = (await b.take("welcome")).id;
    assert((await a.take("users")).users.some((x) => x.id === uid && x.host));
    const m = {
      type: "chat",
      id: randomUUID(),
      channel: "general",
      text: "Hi 🥳",
      direct: [other],
    };
    a.send(m);
    const receipt = await b.take("receipt");
    assert.equal(receipt.id, m.id);
    b.send({ ...receipt, type: "recover" });
    assert.equal((await b.take("post")).text, m.text);
    a.send({ ...m, id: randomUUID(), text: "Fallback", direct: [] });
    assert.equal((await b.take("post")).text, "Fallback");
    h.close();
    await a.take("close");
    host = await db.host({ id: db.list()[0].id });
    assert.equal(host.invite("127.0.0.1"), invite);
    const c = await client(invite, "C");
    assert.equal((await c.take("welcome")).history.length, 2);
    c.close();
    console.log(
      "Pinned TLS, host identity, receipt recovery, fallback and restart passed",
    );
  } finally {
    host.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

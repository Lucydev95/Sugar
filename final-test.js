"use strict";
// Limits of the room server that protect the other members from one of them.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { randomBytes, randomUUID } = require("node:crypto");
const { rooms, connect } = require("./app/room");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-final-")),
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
const png = (w, h, size) => {
  const b = Buffer.alloc(size);
  b.write("89504e470d0a1a0a0000000d49484452", "hex");
  b.writeUInt32BE(w, 16);
  b.writeUInt32BE(h, 20);
  return "data:image/png;base64," + b.toString("base64");
};
// Start, one comment, then the frame with the size.
const jpeg = (w, h) => {
  const b = Buffer.from("ffd8fffe000641414141ffc0001108000000000301", "hex");
  b.writeUInt16BE(h, 15);
  b.writeUInt16BE(w, 17);
  return (
    "data:image/jpeg;base64," +
    Buffer.concat([b, Buffer.alloc(60)]).toString("base64")
  );
};
let host;
const all = [];
async function join(name, owner) {
  const got = [];
  let ended = "";
  const c = connect(
    host.invite("127.0.0.1"),
    name,
    (m) => got.push(m),
    (why) => (ended = why),
    owner,
    randomBytes(32).toString("hex"),
  );
  const member = {
    got,
    send: c.send,
    close: c.close,
    ended: () => ended,
    async find(what, match, from = 0) {
      for (let i = 0; i < 100; i++) {
        const m = got.slice(from).find(match);
        if (m) return m;
        await wait(50);
      }
      throw Error(name + " is missing " + what);
    },
  };
  all.push(member);
  member.id = (await member.find("welcome", (m) => m.type === "welcome")).id;
  return member;
}
const seenAs = (id, match) => (m) =>
  m.type === "users" && m.users.some((u) => u.id === id && match(u));

(async () => {
  host = await rooms(root).host({ title: "Limits", port: 0 });
  const owner = await join("Owner", host.owner),
    ann = await join("Ann"),
    bob = await join("Bob");

  // Pictures count by their size on the screen, not only by their length.
  const good = png(1280, 720, 900);
  ann.send({ type: "profile", status: "one", avatar: good, banner: "" });
  await bob.find(
    "picture",
    seenAs(ann.id, (u) => u.avatar === good),
  );
  for (const bad of [
    png(15500, 15500, 900),
    png(0, 10, 900),
    jpeg(9000, 20),
    "data:image/png;base64,AAAA",
  ]) {
    const from = bob.got.length;
    ann.send({
      type: "profile",
      status: randomUUID(),
      avatar: bad,
      banner: "",
    });
    const list = await bob.find("list", (m) => m.type === "users", from);
    assert.equal(list.users.find((u) => u.id === ann.id).avatar, good);
  }
  const photo = jpeg(640, 480);
  ann.send({ type: "profile", status: "two", avatar: photo, banner: "" });
  await bob.find(
    "photo",
    seenAs(ann.id, (u) => u.avatar === photo),
  );
  owner.send({ type: "theme", key: "background", value: png(9000, 9000, 900) });
  owner.send({ type: "theme", key: "icon", value: good });
  const { meta } = await bob.find("icon", (m) => m.meta?.icon === good);
  assert(!meta.background);
  console.log("Picture sizes passed");

  // Quick changes reach the others as a few lists, ending with the last one.
  await wait(8000);
  let from = bob.got.length;
  for (let i = 0; i < 140; i++)
    ann.send({ type: "profile", status: "n" + i, avatar: photo, banner: "" });
  await bob.find(
    "last status",
    seenAs(ann.id, (u) => u.status === "n139"),
    from,
  );
  const lists = bob.got.slice(from).filter((m) => m.type === "users").length;
  assert(lists >= 8 && lists < 14, lists + " lists");
  console.log("Flood of status changes passed");

  // Nobody can push out a running poll.
  const poll = (who, id) =>
    who.send({
      type: "poll",
      op: "create",
      id,
      channel: "general",
      question: "Q",
      options: ["A", "B"],
      seconds: 0,
    });
  await wait(1000);
  for (let i = 0; i < 31; i++) poll(bob, randomUUID());
  await bob.find("limit", (m) => /running polls first/.test(m.message));
  assert.equal(owner.got.filter((m) => m.type === "post" && m.poll).length, 30);

  // Padding in the repeat data of an event is not kept.
  ann.send({
    type: "schedule",
    op: "create",
    id: randomUUID(),
    title: "Raid",
    text: "",
    repeat: "weekly",
    minutes: 60,
    start: Date.now() + 86400000,
    wall: Date.now() + 86400000,
    zone: "Europe/Budapest",
    shifts: [[0, 60, "x".repeat(5000)]],
  });
  await owner.find("event", (m) => JSON.stringify(m).includes('"Raid"'));
  const event = JSON.stringify(
    owner.got.find((m) => JSON.stringify(m).includes('"Raid"')),
  );
  assert(!event.includes("xxx"));

  // Half an emoji in a request must not end the connection.
  bob.send({ type: "search", id: 1, words: ["a\ud83d"] });
  bob.send({
    type: "chat",
    id: randomUUID(),
    channel: "general",
    text: "x\ud83d",
  });
  await owner.find("text", (m) => m.text === "x\ufffd");
  assert.equal(bob.ended(), "");
  // Changing a message that the host no longer has gets an answer.
  bob.send({ type: "react", id: randomUUID(), from: ann.id, value: "👍" });
  await bob.find("answer", (m) => /too old to change/.test(m.message));
  console.log("Polls, events, broken text and old messages passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const c of all) c.close();
    host?.close();
    await host?.exited;
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 10 });
  });

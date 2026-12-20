const assert = require("node:assert/strict"),
  os = require("node:os"),
  path = require("node:path"),
  fs = require("node:fs");
const { internet, unpack } = require("./app/internet"),
  { rooms, connect } = require("./app/room");
const { randomUUID } = require("node:crypto");
async function test() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-invites-"));
  const host = await rooms(root).host({
    title: "Internet invite test",
    port: 47882,
  });
  const server = internet(),
    guest = internet();
  let local, remote;
  try {
    const raw = await server.share(host);
    assert((await server.share(host)) === raw);
    assert(unpack(raw));
    const received = [];
    const wait = async (type) => {
      for (let n = 0; n < 200; n++) {
        const msg = received.find((e) => e.type === type);
        if (msg) return msg;
        await new Promise((r) => setTimeout(r, 75));
      }
      throw Error("Missing " + type);
    };
    local = connect(
      host.invite("127.0.0.1"),
      "Host",
      () => {},
      () => {},
      host.owner,
    );
    const route = await guest.route(raw);
    assert(route !== host.invite("127.0.0.1"));
    remote = connect(
      route,
      "Guest",
      (m) => received.push(m),
      () => received.push({ type: "closed" }),
    );
    assert.equal((await wait("welcome")).title, "Internet invite test");
    local.send({
      type: "chat",
      channel: "general",
      id: randomUUID(),
      text: "Testing internet link",
    });
    assert.equal((await wait("post")).text, "Testing internet link");
    server.stop();
    await wait("closed");
    console.log(
      "Public relay invite, pinned TLS, room entry, chat and shutdown passed",
    );
  } finally {
    remote?.close();
    local?.close();
    guest.stop();
    server.stop();
    host.close();
  }
}
test().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

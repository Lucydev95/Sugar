"use strict";
// Whether somebody is online on a server, asked without joining it, and the list of
// joined servers. Uses the real room server. A small program takes the place of
// sugar-link, so internet links need no relay. RELAY=1 uses the real one (Linux).
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  { randomBytes } = require("node:crypto");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-servers-"));
const real = process.env.RELAY === "1";
fs.cpSync("app", path.join(root, "app"), { recursive: true });
if (!real) {
  fs.rmSync(path.join(root, "app/sugar-link"), { force: true });
  fs.writeFileSync(
    path.join(root, "app/sugar-link"),
    `#!/usr/bin/env node
const fs = require("node:fs"), net = require("node:net");
const [kind, a, b, relay] = process.argv.slice(2);
const place = (key) => ${JSON.stringify(root)} + "/online-" + key;
const input = require("node:readline").createInterface({ input: process.stdin });
input.on("close", () => process.exit());
if (kind === "host") input.once("line", (line) => {
  const key = require("./internet").publicKey(line);
  fs.writeFileSync(place(key), a);
  process.on("exit", () => fs.rmSync(place(key), { force: true }));
  console.log(JSON.stringify({ key, relay: Number(relay ?? 2) }));
});
else if (!fs.existsSync(place(a))) process.exit(1);
else {
  const server = net.createServer((s) => {
    const to = net.connect(Number(fs.readFileSync(place(a), "utf8")), "127.0.0.1");
    s.pipe(to).pipe(s);
    for (const x of [s, to]) x.on("error", () => process.exit()).on("close", () => process.exit());
  }).listen(0, "127.0.0.1", () => console.log(JSON.stringify({ port: server.address().port })));
}
`,
    { mode: 0o755 },
  );
}
const need = (name) => require(path.join(root, "app", name));
const { rooms, connect } = need("room"),
  { internet, unpack } = need("internet"),
  { handover, probe, NOBODY } = need("handover-main"),
  { joined, placeOf } = need("joined-main"),
  storage = need("storage");
const hosts = [],
  lines = [],
  links = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, check) {
  for (const end = Date.now() + (real ? 90000 : 10000); Date.now() < end; ) {
    const value = await check();
    if (value) return value;
    await sleep(50);
  }
  throw Error("Timed out: " + what);
}
const identity = () => randomBytes(32).toString("hex");
async function open(folder, options) {
  const host = await rooms(path.join(root, folder)).host(options);
  hosts.push(host);
  return host;
}
async function join(host, name, key, { presence, owner, invite } = {}) {
  const got = [];
  const line = connect(
    invite || host.invite("127.0.0.1"),
    name,
    (m) => got.push(m),
    () => got.push({ type: "closed" }),
    owner,
    key,
    undefined,
    presence,
  );
  lines.push(line);
  const welcome = await until(name + " joins", () =>
    got.find((m) => m.type === "welcome"),
  );
  return { ...line, got, id: welcome.id };
}
const pinOf = (host) => host.invite("-").split("/")[3];
const ask = (host, key, more) =>
  probe("127.0.0.1", host.port, pinOf(host), {
    status: true,
    identity: key,
    ...more,
  });

(async () => {
  /* What a server tells */
  const night = await open("night", { title: "Night Shift", port: 0 });
  const [ann, ben, cas] = [identity(), identity(), identity()];
  const b = await join(night, "Ben", ben);
  assert.equal(
    (await ask(night, ben)).online,
    false,
    "only the person who asks is there",
  );
  b.close();
  const host = await join(night, "Ann", ann, { owner: night.owner });
  assert.deepEqual(await ask(night, ben), { type: "status", online: true });
  // Strangers learn nothing, also with a valid invite
  assert.equal(await ask(night, cas), null);
  assert.equal(await ask(night, cas, { secret: night.sessionToken }), null);
  assert.equal(await ask(night, "x".repeat(64)), null);
  assert.equal(await ask(night, undefined), null);
  // Asking is not joining
  const users = () => host.got.findLast((m) => m.type === "users").users.length;
  await until("Ben left", () => users() === 1);
  await ask(night, ben);
  assert.equal(users(), 1);
  // Someone invisible stays unseen
  host.send({ type: "presence", state: "invisible" });
  await until(
    "Ann is invisible",
    async () => (await ask(night, ben)).online === false,
  );
  const hiding = await join(night, "Cas", cas, { presence: "invisible" });
  assert.equal((await ask(night, ben)).online, false);
  await sleep(3100);
  host.send({ type: "presence", state: "online" });
  await until("Ann is back", async () => (await ask(night, ben)).online);
  // Banned people learn nothing
  host.send({ type: "ban", key: hiding.id, seconds: 0 });
  await until("the ban", () =>
    hiding.got.find((m) => ["banned", "closed"].includes(m.type)),
  );
  assert.equal(await ask(night, cas), null);
  console.log("What a server tells passed");

  /* The list of joined servers */
  const pc = path.join(root, "pc");
  fs.mkdirSync(pc);
  const file = path.join(pc, "servers.json");
  const guest = internet(path.join(pc, "internet-addresses"));
  const steps = handover({ userData: pc, links: guest, emit() {} });
  const make = () =>
    joined({
      file,
      handover: steps,
      identity: (pin) => storage.identity(pc, "sugar://-/" + pin),
    });
  let list = make();
  const mine = (h) => storage.identity(pc, h.invite("-"));
  const empty = await open("empty", { title: "Empty", port: 0 });
  const direct = night.invite("127.0.0.1");
  for (const h of [night, empty]) {
    (await join(h, "Dan", mine(h))).close();
    list.remember(
      pinOf(h),
      h === night ? "Night Shift" : "Empty",
      h.invite("127.0.0.1"),
    );
  }
  assert.deepEqual(
    list.list().map((s) => s.title),
    ["Empty", "Night Shift"],
  );
  const text = fs.readFileSync(file, "utf8");
  for (const secret of [direct.slice(-64), empty.invite("-").slice(-64)])
    assert(!text.includes(secret), "invite secrets stay out of the file");
  list = make();
  assert.equal(await list.glance(pinOf(night)), true);
  await until(
    "Dan left",
    async () => (await list.glance(pinOf(empty))) === false,
  );
  assert.equal(await list.glance("unknown"), false);
  // Back in without the invite
  const again = await list.invite(pinOf(night));
  assert(again.endsWith(NOBODY));
  (await join(night, "Dan", mine(night), { invite: again })).close();
  // Following the server to a stand-in keeps the owner's address
  list.remember(
    pinOf(night),
    "Renamed",
    `sugar://10.0.0.9:5/${pinOf(night)}/${NOBODY}`,
  );
  assert.equal(await list.invite(pinOf(night)), again);
  assert.equal(list.list()[0].title, "Renamed");
  list.routes(pinOf(night), [
    { id: "x", addresses: ["evil.example", 5], port: 1e9, key: "no" },
  ]);
  assert(!fs.readFileSync(file, "utf8").includes("evil"));
  // A stand-in's address is asked too
  list.remember(
    pinOf(night),
    "Moved",
    `sugar://127.0.0.1:1/${pinOf(night)}/${"a".repeat(64)}`,
  );
  assert.equal(await list.glance(pinOf(night)), false);
  list.routes(pinOf(night), [
    { id: "x", addresses: ["127.0.0.1"], port: night.port },
  ]);
  assert.equal(await list.glance(pinOf(night)), true);
  assert((await list.invite(pinOf(night))).includes(":" + night.port + "/"));
  list.forget(pinOf(night));
  assert.equal(make().list().length, 1);
  for (const bad of ["{", '{"a":1}', '[null,{"pin":"x"}]']) {
    fs.writeFileSync(file, bad);
    assert.deepEqual(make().list(), []);
  }
  assert.equal(placeOf("sugar://nope"), null);
  console.log("The list of joined servers passed");

  /* An internet address that survives a restart */
  const remember = path.join(root, "host-addresses");
  let relay = internet(remember);
  links.push(relay);
  let den = await open("den", { title: "Den", port: 0 });
  const id = den.id;
  relay.resume(den);
  assert(
    !fs.existsSync(remember),
    "a server that was never shared stays offline",
  );
  const first = await relay.share(den);
  await until("the relay is saved", () => fs.existsSync(remember));
  assert.equal(await relay.share(den), first);
  list = make();
  const route = await guest.route(first);
  (await join(den, "Dan", mine(den), { invite: route })).close();
  guest.stop();
  list.remember(pinOf(den), "Den", first);
  assert.equal(await list.glance(pinOf(den)), false);
  relay.stop();
  den.close();
  await den.exited;
  assert.equal(await list.glance(pinOf(den)), false);
  relay = internet(remember);
  links.push(relay);
  den = await open("den", { id });
  relay.resume(den);
  await join(den, "Ann", ann, { owner: den.owner });
  await until("the dot after a restart", () => list.glance(pinOf(den)));
  const back = await list.invite(pinOf(den));
  assert.equal(unpack(back).key, unpack(first).key);
  await join(den, "Dan", mine(den), { invite: await guest.route(back) });
  guest.stop();
  // The old link itself still ends with the server, as before
  const stranger = internet();
  links.push(stranger);
  const old = await stranger.route(first);
  await assert.rejects(
    Promise.race([
      join(den, "Eve", identity(), { invite: old }),
      sleep(3000).then(() => Promise.reject(Error("Not let in"))),
    ]),
    /Not let in/,
  );
  console.log("An internet address that survives a restart passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const l of lines) l.close();
    for (const l of links) l.stop();
    for (const h of hosts) h.close();
    await sleep(500);
    fs.rmSync(root, { recursive: true, force: true });
    process.exit();
  });

"use strict";
// Host handover with the real room server. Several computers run in this process, each
// with its own profile folder. A stand-in for the relay network can cut them off.
// RELAY=1 uses sugar-link and the public relays instead, for "leaving" and "crash".
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  net = require("node:net"),
  os = require("node:os"),
  path = require("node:path"),
  { randomUUID, randomBytes, createHash } = require("node:crypto");
const { rooms, connect } = require("./app/room"),
  { publicKey, unpack, internet } = require("./app/internet"),
  storage = require("./app/storage"),
  { handover, probe } = require("./app/handover-main");
const real = process.env.RELAY === "1";
const quick = 1500;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, check, wait = 25000) {
  const end = Date.now() + wait * (real ? 5 : 1);
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw Error("Timed out: " + what);
    await sleep(40);
  }
}

/* ---- The network ---- */
const online = new Map(),
  pcs = [];
function relayFor(pc) {
  if (real) return internet();
  const reach = async ({ key }) => {
    const there = online.get(key);
    if (!there || pc.cut || there.pc.cut) return null;
    const pairs = new Set();
    const server = net.createServer((a) => {
      const b = net.connect(there.port, "127.0.0.1"),
        both = { a, b, ends: [pc, there.pc] };
      wires.add(both);
      const end = () => (a.destroy(), b.destroy(), wires.delete(both));
      for (const s of [a, b]) s.on("error", end).on("close", end);
      a.pipe(b).pipe(a);
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    servers.add(server);
    return { port: server.address().port, stop: () => server.close() };
  };
  return {
    reach,
    keep(port, key) {
      const pub = publicKey(key),
        entry = { pc, port };
      const add = () => online.set(pub, entry);
      if (!pc.cut) add();
      pc.links.add(add);
      return {
        online: until("link", () => !pc.cut, 90000).then(() => ({
          key: pub,
          relay: 2,
        })),
        stop() {
          pc.links.delete(add);
          if (online.get(pub) === entry) online.delete(pub);
        },
      };
    },
    async route(invite) {
      const peer = unpack(invite);
      if (!peer) return invite;
      const found = await reach(peer);
      if (!found) throw Error("Internet invite unavailable");
      return `sugar://127.0.0.1:${found.port}/${peer.pin}/${peer.secret}`;
    },
  };
}
const wires = new Set(),
  servers = new Set();

/* ---- One computer, wired up like main.js and client.js ---- */
function computer(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-hand-"));
  const db = rooms(path.join(dir, "rooms"));
  const pc = { name, dir, links: new Set(), posts: [], errors: [], log: [] };
  const relay = relayFor(pc);
  const hand = (pc.hand = handover({
    userData: dir,
    links: relay,
    patience: quick,
    ...(!real && { turnTime: 2 * quick }),
    addresses: () => pc.addresses || [],
    ended: () => (pc.host = null),
    emit: (m) => closed(m),
  }));
  async function closed(m) {
    pc.log.push(m);
    pc.joined = false;
    if (m.follow?.closed != null) return (pc.closedBy = m.follow.closed);
    if (!m.follow) return;
    const target = m.follow.open || (await hand.follow());
    if (target) await pc.start({ ...target, follow: true }).catch(() => {});
    else pc.lostFor = "good";
  }
  pc.stop = () => {
    const old = pc.client;
    pc.client = null;
    old?.close();
    hand.stop();
    relay.stop?.();
    pc.host?.close();
    pc.host = null;
    pc.joined = false;
  };
  pc.start = async (options) => {
    if (!options.follow) hand.giveUp();
    pc.stop();
    let known = null;
    if (options.id) {
      known = await hand.claimed(options.id);
      const invite = known ? null : await hand.elsewhere(options.id);
      if (invite) options = { ...options, id: undefined, invite };
    }
    if (!options.invite) {
      pc.host =
        known?.host ?? (await db.host({ port: 0, ...options, handover: true }));
      hand.hosted(pc.host, known || {});
    }
    const room = pc.host;
    const route = room
      ? room.invite("127.0.0.1")
      : await relay.route(options.invite);
    const identity = storage.identity(dir, route);
    let denied = false;
    const c = connect(
      route,
      name,
      (m) => {
        if (pc.client !== c) return;
        if (["denied", "banned", "kicked"].includes(m.type)) {
          denied = true;
          pc.denied = m;
          if (m.type !== "denied") hand.removed();
        }
        if (m.type === "welcome") {
          pc.me = m.id;
          pc.posts = m.history;
          pc.meta = m.meta;
          pc.joined = true;
          pc.lostFor = pc.closedBy = null;
          hand.connected({
            send: c.send,
            me: m.id,
            pin: route.split("/")[3],
            title: m.title,
            invite: options.invite,
          });
        }
        if (m.type === "handover" && !m.op) pc.state = m;
        if (hand.receive(m)) return;
        if (m.type === "post") pc.posts.push(m);
        if (m.type === "history") pc.posts = m.posts;
        if (m.type === "users") pc.users = m.users;
        if (m.type === "social") pc.meta = { ...pc.meta, ...m.meta };
        if (m.type === "admin") pc.admin = m;
        if (m.type === "error") pc.errors.push(m.message);
      },
      () => {
        if (pc.client !== c) return;
        if (room) return;
        const follow = denied ? null : hand.lost("lost");
        closed({ type: "closed", follow });
      },
      room?.owner,
      identity,
      options.password,
    );
    pc.client = c;
    pc.route = route;
    await until(name + " joins", () => pc.joined || pc.client !== c, 8000);
  };
  pc.send = (m) => pc.client.send(m);
  pc.say = (text, channel = "general") =>
    pc.send({ type: "chat", channel, id: randomUUID(), text });
  pc.texts = () => pc.posts.map((p) => p.text);
  pc.sees = (...list) =>
    until(name + " sees " + list, () =>
      list.every((t) => pc.texts().includes(t)),
    );
  // Losing power: everything ends at once and nothing is said.
  pc.crash = () => {
    const h = pc.host;
    for (const w of wires)
      if (w.ends.includes(pc)) (w.a.destroy(), w.b.destroy());
    for (const [k, e] of online) if (e.pc === pc) online.delete(k);
    pc.links.clear();
    h?.child.kill("SIGKILL");
    pc.stop();
  };
  pc.network = (up) => {
    pc.cut = !up;
    if (up) return pc.links.forEach((add) => add());
    for (const w of wires)
      if (w.ends.includes(pc) && w.ends[0] !== w.ends[1])
        (w.a.destroy(), w.b.destroy());
  };
  pc.role = (id) =>
    pc.users.find((u) => u.id === id)?.host
      ? "Owner"
      : pc.meta.roles[id] || "Member";
  pcs.push(pc);
  return pc;
}
const hosts = () => pcs.filter((p) => p.host).map((p) => p.name);
const hostedBy = (pc, ...members) =>
  until("everyone is with " + pc.name, () =>
    [pc, ...members].every(
      (m) => m.joined && m.state?.hosting === pc.me && m.state.on,
    ),
  );
const current = (pc, who) =>
  until(who.name + " has a full copy", () =>
    pc.state?.helpers?.find((h) => h.id === who.me && h.current),
  );
const { pack } = require("./app/internet");
const linkOf = (pc) => {
  const [, , , pin] = pc.host.invite("-").split("/");
  return pc.hand.front().then(
    (peer) =>
      async (options = {}) =>
        pack(
          peer,
          `sugar://-:0/${pin}/` +
            (await pc.host.ticket({
              kind: "internet",
              lasting: true,
              ...options,
            })),
        ),
  );
};
async function party(...names) {
  const [owner, ...rest] = names.map(computer);
  await owner.start({ title: "Den" });
  for (const p of rest)
    await p.start({ invite: owner.host.invite("127.0.0.1") });
  owner.id = owner.host.id;
  return [owner, ...rest];
}
async function trust(owner, helper) {
  owner.send({ type: "handover", op: "add", key: helper.me });
  await until("asked", () => helper.state?.you === "asked");
  helper.send({ type: "handover", op: "accept" });
  await until("accepted", () => helper.state?.you === "ready");
  await current(owner, helper);
}
const finish = async (...list) => {
  for (const p of list) {
    p.hand.giveUp();
    p.stop();
  }
  await sleep(150);
};

const parts = {
  async rights() {
    const [a, b, c] = await party("Ann", "Ben", "Cas");
    const refused = async (pc, m) => {
      const n = pc.errors.length;
      pc.send({ type: "handover", ...m });
      await until("refusal of " + m.op, () => pc.errors.length > n);
    };
    for (const m of [
      { op: "add", key: c.me },
      { op: "take" },
      { op: "give", key: b.me },
      { op: "accept" },
      { op: "decline" },
      { op: "prepared", log: 0 },
      { op: "remove", key: a.me },
    ])
      await refused(b, m);
    await refused(a, { op: "add", key: "nobody" });
    await refused(a, { op: "add", key: a.me });
    // Only people who agreed get files.
    let files = 0;
    const spy = b.hand.receive;
    b.hand.receive = (m) => (m.type === "standby" && files++, spy(m));
    b.send({ type: "standby", op: "list" });
    a.send({ type: "handover", op: "add", key: b.me });
    await until("asked", () => b.state.you === "asked");
    b.send({ type: "standby", op: "list" });
    b.send({ type: "standby", op: "merge", posts: [] });
    await sleep(300);
    assert.equal(files, 0);
    // Nobody else learns the key or the plan.
    assert(!JSON.stringify([b.state, c.state]).includes("seed"));
    assert.equal(c.state.helpers, undefined);
    b.send({ type: "handover", op: "accept" });
    await current(a, b);
    // Someone who hides their address keeps it to themselves until they host.
    b.addresses = ["192.168.7.7"];
    const seen = () =>
      String(c.state.routes.find((r) => r.id === b.me)?.addresses);
    b.hand.hide(true);
    b.hand.hide(false);
    await until("address shown", () => seen() === "192.168.7.7");
    b.hand.hide(true);
    await until("address hidden", () => seen() === "");
    const copy = path.join(b.dir, "standby", a.id);
    const read = (...at) => {
      try {
        return fs.readFileSync(path.join(...at), "utf8");
      } catch {}
    };
    const same = (ext) =>
      read(copy, a.id + "." + ext) === read(a.dir, "rooms", a.id + "." + ext);
    a.say("copied at once");
    await until("log copied", () => same("jsonl"));
    for (const ext of ["json", "social", "admin"])
      await until(ext + " copied", () => same(ext));
    // Windows has no such modes. The profile folder is private there.
    if (process.platform !== "win32")
      assert.equal(fs.statSync(path.join(copy, a.id + ".json")).mode & 0o77, 0);
    // Losing the place deletes the copy and changes every secret address.
    const before = a.state.routes[0].key;
    a.send({ type: "handover", op: "remove", key: b.me });
    await until("copy deleted", () => !fs.existsSync(copy));
    await until("off", () => a.state.on === false);
    await trust(a, b);
    assert.notEqual(a.state.routes[0].key, before);
    a.send({ type: "kick", key: b.me, reason: "" });
    await until("copy deleted after a kick", () => !fs.existsSync(copy));
    await until("off after a kick", () => a.state.on === false);
    await finish(a, b, c);
  },

  async leaving() {
    const [a, b, c] = await party("Ann", "Ben", "Cas");
    await trust(a, b);
    a.send({ type: "role", key: c.me, value: "Moderator" });
    a.say("before");
    await c.sees("before");
    // Written while the server moves
    const talk = setInterval(() => c.joined && c.say("m" + n++), 60);
    let n = 0;
    await sleep(300);
    const make = await linkOf(a),
      link = await make();
    await a.hand.give(b.me, true);
    clearInterval(talk);
    a.stop();
    await hostedBy(b, c);
    assert.deepEqual(hosts(), ["Ben"]);
    const sent = c.texts().filter((t) => /^m\d/.test(t));
    assert(sent.length > 2);
    assert.deepEqual(sent, [...new Set(sent)]);
    await b.sees("before", ...sent);
    // The stand-in hosts, but is not the owner.
    assert.equal(b.role(b.me), "Member");
    assert.equal(b.role(c.me), "Moderator");
    b.send({ type: "theme", key: "icon", value: "" });
    c.send({ type: "ban", key: b.me, seconds: 0, reason: "" });
    await until("host protected", () =>
      c.errors.some((e) => e.includes("hosting")),
    );
    // An old invite still leads to the server.
    const d = computer("Dee");
    await d.start({ invite: link });
    c.send({ type: "ban", key: d.me, seconds: 0, reason: "spam" });
    await until("banned", () => d.denied);
    b.say("while away");

    // The owner comes back, by the usual button
    await a.start({ id: a.id });
    assert.equal(a.host, null);
    await a.sees("before", "while away");
    await until("owner", () => c.role(a.me) === "Owner");
    await until("copy", () => a.state && b.state.away?.copied);
    a.send({ type: "handover", op: "take" });
    await hostedBy(a, b, c);
    assert.deepEqual(hosts(), ["Ann"]);
    assert.equal(a.role(a.me), "Owner");
    await a.sees("before", "while away", ...sent);
    d.denied = null;
    await d.start({ invite: link }).catch(() => {});
    await until("still banned", () => d.denied?.type === "banned");
    assert(
      fs.existsSync(
        path.join(a.dir, "rooms", ".before-" + a.id, a.id + ".json"),
      ),
    );
    // And it survives a normal restart, links included.
    a.stop();
    b.stop();
    c.stop();
    await a.start({ id: a.id });
    assert(a.host);
    await a.sees("before", "while away");
    const e = computer("Eve");
    await until("link online", () => a.hand.front());
    await e.start({ invite: link });
    await finish(a, b, c, d, e);
  },

  async crash() {
    const [a, b, c, d] = await party("Ann", "Ben", "Cas", "Dee");
    await trust(a, b);
    await trust(a, c);
    a.say("one");
    await d.sees("one");
    await current(a, b);
    await current(a, c);
    // The others have to know the relay, or they can't look for Ben there.
    if (real) {
      await until("link online", () => a.hand.front());
      await sleep(3000);
    }
    a.crash();
    // Only the first stand-in takes over.
    await hostedBy(b, c, d);
    assert.deepEqual(hosts(), ["Ben"]);
    d.say("two");
    await c.sees("one", "two");
    // The last second before a crash can be lost, so wait for the copy itself.
    const log = path.join(c.dir, "standby", a.id, a.id + ".jsonl");
    await until("next copy", () =>
      fs.readFileSync(log, "utf8").includes('"two"'),
    );
    // Nobody sees that an invisible stand-in is here, but they still help.
    c.send({ type: "presence", state: "invisible" });
    await until(
      "invisible",
      () => b.state.helpers.find((h) => h.id === c.me)?.online === false,
    );
    // And the second one after that.
    b.crash();
    await hostedBy(c, d);
    await d.sees("one", "two");
    d.say("three");
    await c.sees("three");
    // The first two come back at the same time.
    await Promise.all([
      a.start({ id: a.id }),
      b.hand.open(a.id).then((o) => b.start({ ...o, follow: true })),
    ]);
    await hostedBy(c, a, b, d);
    await a.sees("one", "two", "three");
    assert.deepEqual(hosts(), ["Cas"]);
    await finish(a, b, c, d);
  },

  async split() {
    const [a, b, c, d] = await party("Ann", "Ben", "Cas", "Dee");
    await trust(a, b);
    const make = await linkOf(a);
    // Join over the relay, so that the network can fail.
    for (const p of [b, c]) await p.start({ invite: await make() });
    await current(a, b);
    a.say("together");
    await c.sees("together");
    a.network(false);
    // Dee sits next to the old host and stays there.
    await hostedBy(b, c);
    assert.deepEqual(hosts().sort(), ["Ann", "Ben"]);
    a.say("old side");
    d.say("old side too");
    c.say("new side");
    await d.sees("old side", "old side too");
    a.network(true);
    a.send({ type: "ping" });
    await hostedBy(b, a, c, d);
    assert.deepEqual(hosts(), ["Ben"]);
    // Nothing that was written on either side is lost, and it is in order.
    for (const p of [a, b, c, d])
      await p.sees("together", "old side", "old side too", "new side");
    const times = b.posts.map((p) => p.time);
    assert.deepEqual(
      times,
      [...times].sort((x, y) => x - y),
    );
    assert.equal(new Set(b.posts.map((p) => p.id)).size, b.posts.length);
    await finish(a, b, c, d);
  },

  async alone() {
    // The stand-in loses its connection, not the host.
    const [a, b, c] = await party("Ann", "Ben", "Cas");
    await trust(a, b);
    await b.start({ invite: await (await linkOf(a))() });
    await current(a, b);
    b.network(false);
    await until("both host", () => b.host && b.joined);
    b.say("in the dark");
    await b.sees("in the dark");
    c.say("as usual");
    b.network(true);
    await hostedBy(a, b, c);
    assert.deepEqual(hosts(), ["Ann"]);
    await c.sees("as usual", "in the dark");
    // Closed on purpose: nobody takes over.
    await current(a, b);
    await a.hand.close();
    a.stop();
    await until("told", () => b.closedBy === "Ann" && c.closedBy === "Ann");
    await sleep(quick * 3);
    assert.deepEqual(hosts(), []);
    // The stand-in may still open it by hand, and gives it back.
    assert.deepEqual(b.hand.list()[0], {
      id: a.id,
      title: "Den",
      owner: "Ann",
    });
    assert.deepEqual(await b.hand.open(a.id), { nobody: true });
    await b.start({ ...(await b.hand.open(a.id, true)), follow: true });
    b.say("opened by hand");
    await b.sees("opened by hand");
    b.stop();
    await a.start({ id: a.id });
    assert(a.host);
    a.say("later");
    await b.start({ ...(await b.hand.open(a.id)), follow: true });
    await a.sees("opened by hand", "later");
    await finish(a, b, c);
  },

  async failing() {
    const [a, b, c] = await party("Ann", "Ben", "Cas");
    await trust(a, b);
    // A helper whose disk or program fails leaves the server where it is.
    const receive = b.hand.receive;
    b.hand.receive = (m) =>
      m.type === "handover" && m.op === "prepare"
        ? (b.send({ type: "handover", op: "failed" }), true)
        : receive(m);
    await assert.rejects(a.hand.give(b.me), /could not start/);
    assert(a.host && a.joined);
    a.say("still here");
    await c.sees("still here");
    b.hand.receive = receive;
    // The helper dies in the middle of it.
    b.hand.receive = (m) =>
      m.type === "handover" && m.op === "prepare"
        ? (b.crash(), true)
        : receive(m);
    await assert.rejects(a.hand.give(b.me), /disconnected/);
    a.say("and here");
    await c.sees("and here");
    assert.deepEqual(hosts(), ["Ann"]);
    // Someone without the key gets no answer, and no server at the wrong certificate.
    const [, , at, pin] = a.host.invite("127.0.0.1").split("/"),
      port = Number(at.split(":")[1]);
    assert.equal(
      await probe("127.0.0.1", port, pin, { peer: "0".repeat(64) }),
      null,
    );
    assert.equal(await probe("127.0.0.1", port, "A".repeat(64)), null);
    assert(await probe("127.0.0.1", port, pin));
    await finish(a, b, c);
    // Encrypted servers stay where they are.
    const e = computer("Eli"),
      f = computer("Fay");
    await e.start({ title: "Vault", passphrase: "long enough key" });
    await f.start({ invite: e.host.invite("127.0.0.1") });
    await until("state", () => e.state);
    assert.equal(e.state.available, false);
    e.send({ type: "handover", op: "add", key: f.me });
    await until("refused", () => e.errors.length);
    await finish(e, f);
  },
};
(async () => {
  const wanted = (process.env.ONLY || Object.keys(parts).join()).split(",");
  for (const name of wanted) {
    const start = Date.now();
    await parts[name]();
    console.log(name + " passed in " + (Date.now() - start) + " ms");
  }
})()
  .catch((e) => {
    console.error(e);
    for (const p of pcs)
      console.error(p.name, {
        host: !!p.host,
        joined: p.joined,
        hosting: p.state?.hosting === p.me,
        errors: p.errors,
        log: JSON.stringify(p.log.slice(-4)),
        helpers: p.state?.helpers,
        away: p.state?.away,
      });
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const p of pcs) {
      p.hand.giveUp();
      p.stop();
    }
    await sleep(300);
    for (const s of servers) s.close();
    if (!process.env.KEEP)
      for (const p of pcs) fs.rmSync(p.dir, { recursive: true, force: true });
    process.exit();
  });

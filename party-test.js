const assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os"),
  { randomUUID } = require("node:crypto");
const { rooms, connect } = require("./app/room");
process.env.RALLY_PARTY_SECONDS = "3";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-party-")),
  db = rooms(root);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
async function open(who, owner) {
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
    for (let n = 0; n < 300; n++) {
      const i = events.findIndex((m) => m.type === type && condition(m));
      if (i >= 0) return events.splice(i, 1)[0];
      await wait(20);
    }
    throw Error(who + " is missing " + type + " " + condition);
  };
  const c = { ...socket, events, take };
  c.act = (action, more) => socket.send({ ...more, type: "party", action });
  c.state = async (condition) =>
    (await take("party", (m) => m.party && condition(m.party))).party;
  // The host answers in order, so everything sent earlier has been handled.
  c.sync = async () => {
    c.act("join", { id: "none" });
    await take("error", (m) => m.message === "That party has ended");
  };
  c.error = (text) => take("error", (m) => m.message.includes(text));
  c.none = (type, condition = () => true) =>
    assert(
      !events.some((m) => m.type === type && condition(m)),
      who + " should not get " + type,
    );
  c.id = (await take("welcome")).id;
  await take("parties");
  return c;
}
// Handle everything already sent, then forget it.
async function settle(...all) {
  for (const c of all) await c.sync();
  for (const c of all) await c.sync();
  for (const c of all) c.events.length = 0;
}
const clip = (c, id, name, pieces) =>
  pieces.forEach((data, part) =>
    c.act("clip", { id, name, part, parts: pieces.length, data }),
  );
(async () => {
  server = await db.host({ title: "Party", port: 47893 });
  const a = await open("A", server.owner),
    b = await open("B"),
    c = await open("C"),
    d = await open("D");
  const user = async (c, uid, condition) =>
    (
      await c.take("users", (m) =>
        m.users.some((u) => u.id === uid && condition(u)),
      )
    ).users.find((u) => u.id === uid);

  // Visibility, chat and names
  b.act("start", { title: "  Friday\nnight " });
  b.act("start", { title: "x".repeat(41) });
  await settle(a, b);
  b.act("start", { title: " Friday night " });
  let party = await b.state(() => true);
  assert.equal(party.title, "Friday night");
  assert.equal(party.zone, "Party: Friday night");
  assert.equal(party.leader, b.id);
  assert.deepEqual(party.members, [b.id]);
  assert.deepEqual(party.clips, []);
  assert.equal(party.check, null);
  assert.deepEqual(party.vote, {
    open: true,
    winner: null,
    tied: false,
    games: [],
  });
  assert.deepEqual((await b.take("party-history")).messages, []);
  const listed = (await a.take("parties", (m) => m.parties.length)).parties;
  assert.deepEqual(listed, [
    {
      id: party.id,
      title: party.title,
      zone: party.zone,
      leader: b.id,
      members: [b.id],
    },
  ]);
  a.act("start", { title: "FRIDAY NIGHT" });
  await a.error("already running");
  const secret = "secret-" + randomUUID(),
    say = { id: randomUUID(), text: secret };
  b.act("say", say);
  b.act("say", { ...say, text: "again" });
  b.act("say", { id: "nope", text: "bad id" });
  b.act("say", { id: randomUUID(), text: "x".repeat(2001) });
  a.act("say", { id: randomUUID(), text: "outsider" });
  a.act("propose", { name: "outsider" });
  a.act("check");
  a.act("play", { clip: "fx:0" });
  await a.sync();
  await b.sync();
  const said = await b.take("party-message");
  assert.equal(said.party, party.id);
  assert.equal(said.message.text, secret);
  assert.equal(said.message.from, b.id);
  assert.equal(said.message.name, "B");
  assert(Math.abs(said.message.time - Date.now()) < 60000);
  await a.sync();
  b.none("party-message");
  b.none("party");
  for (const type of ["party", "party-message", "party-history", "party-play"])
    a.none(type);
  c.act("join", { id: party.id });
  await c.state((p) => p.members.length === 2);
  assert.deepEqual((await c.take("party-history")).messages, [said.message]);
  await b.state((p) => p.members.includes(c.id));
  console.log("Party list, names, history and chat privacy passed");

  // Voice zone
  await settle(a, b, c, d);
  d.send({ type: "voice", zone: party.zone, active: true });
  await d.sync();
  d.none("users");
  b.send({ type: "voice", zone: party.zone, active: true });
  c.send({ type: "voice", zone: party.zone, active: true });
  await user(a, b.id, (u) => u.voice && u.zone === party.zone);
  await user(a, c.id, (u) => u.voice && u.zone === party.zone);

  // Leader handover resets the zone and removes votes
  await settle(a, b, c, d);
  c.act("end");
  c.act("pick");
  await c.sync();
  b.act("propose", { name: "Chess" });
  await c.state((p) => p.vote.games[0]?.votes[0] === b.id);
  b.act("leave");
  const left = await b.take("party", (m) => !m.party);
  assert(!left.ended);
  party = await c.state((p) => p.leader === c.id);
  assert.deepEqual(party.members, [c.id]);
  assert.deepEqual(party.vote.games[0].votes, []);
  await user(a, b.id, (u) => !u.voice && u.zone === "Lounge");
  await a.take("parties", (m) => m.parties[0].leader === c.id);
  console.log("Private voice zone and leader handover passed");

  // Reader may take part, not add things. An admin may end from outside.
  a.send({ type: "role", key: d.id, value: "Reader" });
  await d.take("social", (m) => m.meta.roles[d.id] === "Reader");
  b.act("join", { id: party.id });
  d.act("start", { title: "Reader" });
  d.act("join", { id: party.id });
  await d.state((p) => p.members.length === 3);
  await settle(b, c, d);
  d.act("say", { id: randomUUID(), text: "no" });
  d.act("propose", { name: "no" });
  clip(d, randomUUID(), "no", ["AAAA"]);
  d.act("end", { party: party.id });
  d.act("revote");
  await d.sync();
  d.none("party");
  d.none("party-message");
  d.act("vote", { game: party.vote.games[0].id, active: true });
  await c.state((p) => p.vote.games[0].votes[0] === d.id);
  d.act("play", { clip: "fx:5" });
  assert.equal((await c.take("party-play")).from, d.id);
  d.send({ type: "voice", zone: party.zone, active: true });
  await user(a, d.id, (u) => u.voice && u.zone === party.zone);
  console.log("Reader limits passed");

  // Ready check: completion, change, departure, timeout
  await settle(a, b, c, d);
  b.act("answer", { ready: true });
  b.act("check");
  let check = (await c.state((p) => p.check)).check;
  assert.equal(check.by, b.id);
  assert.deepEqual(check.answers, { [b.id]: true });
  assert(!check.done && check.remaining > 1500 && check.remaining <= 3000);
  const first = check.id;
  c.act("check");
  c.act("answer", { ready: false });
  c.act("answer", { ready: "yes" });
  await b.state((p) => p.check?.answers[c.id] === false && !p.check.done);
  c.act("answer", { ready: true });
  await b.state((p) => p.check?.answers[c.id] === true && !p.check.done);
  d.act("leave");
  check = (await b.state((p) => p.check?.done)).check;
  assert.equal(check.id, first);
  assert.equal(check.remaining, 0);
  await settle(b, c, d);
  c.act("check");
  await b.state((p) => p.check.id !== first && !p.check.done);
  const began = Date.now();
  d.act("join", { id: party.id });
  await d.state(() => true);
  b.act("answer", { ready: true });
  await b.state((p) => p.check.answers[b.id] && !p.check.done);
  check = (await b.state((p) => p.check.done)).check;
  assert(Date.now() - began > 1500);
  assert(!(d.id in check.answers));
  b.act("answer", { ready: false });
  await settle(b, c, d);
  console.log("Ready check passed");

  // Game vote
  b.act("propose", { name: " cHESS " });
  await b.error("already on the list");
  b.act("propose", { name: "Go" });
  let vote = (await c.state((p) => p.vote.games.length === 2)).vote;
  const [chess, go] = vote.games;
  assert.deepEqual(go.votes, [b.id]);
  d.act("drop", { game: go.id });
  d.act("vote", { game: go.id, active: true });
  d.act("vote", { game: chess.id, active: true });
  d.act("vote", { game: chess.id, active: true });
  d.act("vote", { game: chess.id, active: "yes" });
  b.act("pick");
  await b.sync();
  vote = (
    await c.state((p) => p.vote.games.every((g) => g.votes.includes(d.id)))
  ).vote;
  assert(vote.open);
  assert.deepEqual(vote.games[1].votes, [b.id, d.id]);
  c.act("pick");
  vote = (await b.state((p) => !p.vote.open)).vote;
  assert.equal(vote.winner, go.id);
  assert.equal(vote.tied, false);
  await settle(b, c, d);
  b.act("propose", { name: "Late" });
  b.act("vote", { game: chess.id, active: true });
  b.act("drop", { game: go.id });
  await b.sync();
  b.none("party");
  b.act("revote");
  c.act("revote");
  vote = (await b.state((p) => p.vote.open)).vote;
  assert.equal(vote.winner, null);
  assert(vote.games.length === 2 && vote.games.every((g) => !g.votes.length));
  c.act("pick");
  await c.error("Nobody has voted");
  c.act("vote", { game: go.id, active: true });
  c.act("vote", { game: chess.id, active: true });
  c.act("pick");
  vote = (await b.state((p) => !p.vote.open)).vote;
  assert(vote.tied && [go.id, chess.id].includes(vote.winner));
  await settle(b, c);
  c.act("revote");
  await b.state((p) => p.vote.open);
  b.act("drop", { game: go.id });
  await b.state((p) => p.vote.games.length === 1);
  for (let n = 0; n < 20; n++) b.act("propose", { name: "Game " + n });
  await b.error("20 games");
  console.log("Approval vote, tie, pick and revote passed");

  // Clips
  await settle(b, c, d);
  const sound = require("node:crypto").randomBytes(150000).toString("base64"),
    pieces = [
      sound.slice(0, 90000),
      sound.slice(90000, 180000),
      sound.slice(180000),
    ];
  const horn = randomUUID();
  // Highlights are only IDs. The clips themselves travel between members.
  const best = randomUUID();
  b.act("highlight", { id: "nope" });
  b.act("highlight", { id: best });
  b.act("highlight", { id: best });
  const reel = (await c.state((p) => p.reel.length)).reel;
  assert.deepEqual(reel, [{ id: best, by: b.id }]);
  d.act("unhighlight", { id: best });
  await settle(b, c, d);
  b.act("unhighlight", { id: best });
  await c.state((p) => !p.reel.length);
  clip(b, horn, "Horn", pieces);
  const clips = (await c.state((p) => p.clips.length)).clips;
  assert.deepEqual(clips, [{ id: horn, name: "Horn", by: b.id, size: 150000 }]);
  c.act("fetch", { clip: horn });
  const got = await c.take("party-clip");
  assert(got.clip === horn && got.data === sound);
  b.none("party-clip");
  a.act("fetch", { clip: horn });
  await a.sync();
  a.none("party-clip");
  clip(b, horn, "Same id", ["AAAA"]);
  clip(b, randomUUID(), "Broken", ["AAA", "*==="]);
  await b.error("could not be read");
  clip(b, randomUUID(), "Long piece", ["A".repeat(90004)]);
  await b.error("too large");
  clip(b, randomUUID(), "Long", Array(8).fill("A".repeat(90000)));
  await b.error("too large");
  const partial = { id: randomUUID(), name: "Skip", parts: 3, data: "AAAA" };
  b.act("clip", { ...partial, part: 0 });
  b.act("clip", { ...partial, part: 2 });
  b.act("clip", { ...partial, part: 1 });
  b.act("clip", { ...partial, part: 2 });
  await settle(b, c, d);
  // Part 0 restarts an upload
  b.act("clip", { ...partial, part: 0 });
  clip(b, partial.id, "Fresh", ["AAAA", "AAAA"]);
  const fresh = await c.state((p) => p.clips.length === 2);
  assert.equal(fresh.clips[1].name, "Fresh");
  assert.equal(fresh.clips[1].size, 6);
  // The largest allowed upload
  const whole = Array(7).fill("A".repeat(90000)).concat("A".repeat(70000));
  clip(b, randomUUID(), "Whole", whole);
  await c.state((p) => p.clips.length === 3);
  for (let n = 0; n < 9; n++) clip(c, randomUUID(), "Clip " + n, ["AAAA"]);
  await b.state((p) => p.clips.length === 12);
  clip(b, randomUUID(), "Thirteen", ["AAAA", "AAAA"]);
  await b.error("full");
  d.act("unclip", { clip: horn });
  await d.sync();
  await settle(b, c, d);
  b.act("unclip", { clip: horn });
  const rest = (await c.state((p) => p.clips.length === 11)).clips;
  assert(!rest.some((c) => c.id === horn));
  // Play limit
  b.act("play", { clip: horn });
  b.act("play", { clip: "fx:6" });
  b.act("play", { clip: "fx:0" });
  b.act("play", { clip: partial.id });
  assert.equal((await b.take("party-play")).clip, "fx:0");
  c.act("play", { clip: partial.id });
  assert.equal((await b.take("party-play")).from, c.id);
  await settle(b, c, d);
  await wait(1000);
  b.act("play", { clip: partial.id });
  assert.equal((await c.take("party-play")).clip, partial.id);
  await b.sync();
  c.none("party-play");
  console.log("Clip uploads, limits, fetch and play rate passed");

  // Malformed input, from a member and an outsider
  const actions =
    "start join leave end say check answer propose vote drop pick revote clip unclip highlight unhighlight fetch play none"
      .split(" ")
      .filter((x) => x !== "leave");
  const junk = [
    null,
    true,
    -1,
    1.5,
    1e300,
    "",
    "\0",
    "é🥳",
    [],
    [[1]],
    {},
    { id: 1 },
  ];
  const keys =
    "id title party text ready name game active part parts data clip".split(
      " ",
    );
  await wait(2000);
  await Promise.all(
    [a, b].map(async (c) => {
      for (const value of [[], 5, "x"]) c.send(value);
      c.send({ type: ["party"] });
      for (const action of [null, 5, [], {}]) c.send({ type: "party", action });
      for (const action of actions) {
        c.act(action);
        for (const value of junk) {
          // An empty end is a real request from an admin or leader.
          if (value === null && action === "end") continue;
          c.act(action, Object.fromEntries(keys.map((k) => [k, value])));
          await wait(18);
        }
        const good = {
          id: randomUUID(),
          name: "é",
          text: "ok",
          part: 0,
          parts: 1,
          data: "é",
        };
        if (action === "clip" || action === "say")
          for (const key of keys) {
            c.act(action, { ...good, [key]: { x: [] } });
            await wait(18);
          }
      }
      await c.sync();
      c.none("gone");
    }),
  );
  await settle(a, b, c, d);
  console.log("Malformed messages passed");

  // Switching, ending and closing
  for (let n = 0; n < 2; n++) {
    a.act("start", { title: "Second " + n });
    await a.state((p) => p.title === "Second " + n);
  }
  a.act("end", { party: party.id });
  assert((await c.take("party", (m) => !m.party)).ended);
  await user(b, c.id, (u) => !u.voice && u.zone === "Lounge");
  await b.take(
    "parties",
    (m) => m.parties.length === 1 && m.parties[0].title === "Second 1",
  );
  a.act("leave");
  await b.take("parties", (m) => !m.parties.length);
  console.log("Switching, ending and closing passed");

  // Losing the connection
  await settle(a, b, c, d);
  c.act("start", { title: "Grace" });
  const grace = await c.state(() => true);
  c.act("say", { id: randomUUID(), text: secret });
  c.act("propose", { name: "Chess" });
  clip(c, randomUUID(), "Kept", ["AAAA"]);
  await c.state((p) => p.clips.length);
  c.send({ type: "voice", zone: grace.zone, active: true });
  await user(a, c.id, (u) => u.voice);
  await settle(a);
  c.close();
  const idle = (
    await a.take("parties", (m) => m.parties[0]?.members.length === 0)
  ).parties;
  assert.equal(idle[0].leader, null);
  const back = await open("C");
  assert.equal(back.id, c.id);
  back.act("join", { id: grace.id });
  const kept = await back.state(() => true);
  assert.equal(kept.leader, c.id);
  assert.equal(kept.clips[0].name, "Kept");
  assert.deepEqual(kept.vote.games[0].votes, [c.id]);
  assert.equal((await back.take("party-history")).messages[0].text, secret);
  await wait(4200);
  await settle(a, back);
  back.act("check");
  assert((await back.state(() => true)).check.done);
  b.act("join", { id: grace.id });
  await b.state((p) => p.members.length === 2);
  back.close();
  assert.equal((await b.state((p) => p.members.length === 1)).leader, b.id);
  await settle(a);
  b.close();
  await a.take("parties", (m) => m.parties[0]?.members.length === 0);
  const gone = Date.now();
  await a.take("parties", (m) => !m.parties.length);
  assert(Date.now() - gone > 2500);
  a.act("join", { id: grace.id });
  await a.error("has ended");
  console.log("Disconnect grace and rejoin passed");

  // Limit, then nothing on disk
  const f = await open("F");
  const more = await Promise.all([..."GHIJKLMN"].map((x) => open(x)));
  more.forEach((c, n) => c.act("start", { title: "Many " + n }));
  await f.take("parties", (m) => m.parties.length === 8);
  f.act("start", { title: "Nine" });
  await f.error("8 parties");
  server.close();
  await f.take("gone");
  for (const file of fs.readdirSync(root)) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    for (const word of [secret, "Friday night", "Horn", "Grace", "Chess"])
      assert(!text.includes(word), file + " contains party data");
  }
  console.log("Party limit passed and nothing was written to disk");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    server?.close();
    await wait(200);
    fs.rmSync(root, { recursive: true, force: true });
    process.exit();
  });

"use strict";
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  { spawn } = require("node:child_process"),
  { once } = require("node:events");
const { rooms, connect } = require("./app/room"),
  { save, restore } = require("./app/archive"),
  { backups, fileName } = require("./app/backups");
const windows = process.platform === "win32";
const { randomUUID } = crypto;
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sugar9-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const HOUR = 3600000;
const running = new Set();
const saved = (dir) =>
  fs.readdirSync(dir).filter((f) => f.endsWith(".sugarbackup"));
const leftovers = (root) =>
  fs.readdirSync(root).filter((f) => f.startsWith("."));
async function until(check, text) {
  for (let i = 0; i < 400; i++) {
    const value = await check();
    if (value) return value;
    await wait(25);
  }
  throw Error("Timed out: " + text);
}
// Enough of a room for the archive and the list.
function room(root, title = "Clubhouse") {
  const id = randomUUID(),
    base = path.join(root, id);
  const config = { id, title, port: 47950, cert: [1], key: [2], secret: "s" };
  fs.writeFileSync(base + ".json", JSON.stringify(config));
  fs.writeFileSync(base + ".jsonl", '{"text":"hello"}\n');
  fs.writeFileSync(base + ".social", '{"roles":{}}');
  fs.writeFileSync(base + ".admin", '{"known":{}}');
  fs.writeFileSync(base + ".extra", '{"polls":{},"events":[]}');
  fs.writeFileSync(base + ".voice", "sound");
  return id;
}
const keyring = (over) => ({
  isEncryptionAvailable: () => true,
  getSelectedStorageBackend: () => "gnome_libsecret",
  encryptString: (s) => Buffer.from([...Buffer.from(s)].map((b) => b ^ 90)),
  decryptString: (b) => Buffer.from(b.map((v) => v ^ 90)).toString(),
  ...over,
});
function setup(over = {}) {
  const root = temp(),
    out = temp(),
    db = rooms(root),
    state = { now: Date.UTC(2026, 0, 2, 3, 4, 5), host: null, busy: false };
  const file = path.join(temp(), "backups.json");
  const open = (more) =>
    backups({
      root,
      file,
      list: db.list,
      host: () => state.host,
      busy: () => state.busy,
      clock: () => state.now,
      platform: "linux",
      safeStorage: keyring(),
      ...over,
      ...more,
    });
  return { root, out, db, state, file, open, b: open() };
}
const settings = (id, pass, over) => ({
  id,
  enabled: true,
  hours: 2,
  keep: 3,
  pass,
  ...over,
});

async function oldFormat() {
  const root = temp(),
    id = room(root),
    pass = randomUUID(),
    ext = ["json", "jsonl", "social"];
  const parts = ext.map((e) => fs.readFileSync(path.join(root, id + "." + e)));
  const salt = crypto.randomBytes(16),
    iv = crypto.randomBytes(12),
    lengths = Buffer.alloc(24);
  parts.forEach((p, i) => lengths.writeBigUInt64BE(BigInt(p.length), 8 * i));
  const header = Buffer.concat([Buffer.from("SUGAR08!"), salt, iv, lengths]);
  const key = crypto.scryptSync(pass, salt, 32, {
    N: 65536,
    r: 8,
    p: 1,
    maxmem: 128 * 1024 * 1024,
  });
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(header);
  const body = Buffer.concat([
    header,
    cipher.update(Buffer.concat(parts)),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const file = path.join(temp(), "old.sugarbackup"),
    dest = temp();
  fs.writeFileSync(file, body);
  assert.equal(await restore(dest, file, pass), id);
  assert.deepEqual(
    fs.readdirSync(dest).sort(),
    ext.map((e) => id + "." + e).sort(),
  );
  assert.equal(
    fs.readFileSync(path.join(dest, id + ".jsonl"), "utf8"),
    parts[1].toString(),
  );
  await assert.rejects(restore(dest, file, pass), /already exists/);

  // New format: all files, with damaged lengths and leftovers refused.
  const now = path.join(temp(), "new.sugarbackup"),
    second = temp();
  await save(root, id, now, pass);
  assert.equal(fs.readFileSync(now).toString("latin1", 0, 8), "SUGAR10!");
  const good = fs.readFileSync(now),
    bad = now + ".bad";
  for (const at of [36, 44, 52, 60, 68, 76])
    for (const value of [2n ** 64n - 1n, 2n ** 53n, 0n]) {
      const copy = Buffer.from(good);
      copy.writeBigUInt64BE(value, at);
      fs.writeFileSync(bad, copy);
      await assert.rejects(restore(second, bad, pass), /Invalid backup/);
    }
  // Same total size, but moved between two files: only the seal notices.
  const copy = Buffer.from(good);
  copy.writeBigUInt64BE(good.readBigUInt64BE(52) + 1n, 52);
  copy.writeBigUInt64BE(good.readBigUInt64BE(60) - 1n, 60);
  fs.writeFileSync(bad, copy);
  await assert.rejects(restore(second, bad, pass), /password or damaged/);
  for (const cut of [10, 60, 76, 80, good.length - 1]) {
    fs.writeFileSync(bad, good.subarray(0, cut));
    await assert.rejects(restore(second, bad, pass));
  }
  assert.deepEqual(fs.readdirSync(second), []);
  fs.writeFileSync(path.join(second, id + ".admin"), "mine");
  await assert.rejects(restore(second, now, pass), /already exists/);
  assert.deepEqual(fs.readdirSync(second), [id + ".admin"]);
  fs.unlinkSync(path.join(second, id + ".admin"));
  assert.equal(await restore(second, now, pass), id);
  assert.equal(
    fs.readFileSync(path.join(second, id + ".admin"), "utf8"),
    '{"known":{}}',
  );
}

async function schedule() {
  const { root, out, state, b, file, open } = setup(),
    pass = randomUUID(),
    id = room(root),
    other = room(root, "Other");
  assert.equal(b.get(id), null);
  assert.throws(() => b.set(settings(id, pass)), /folder/);
  assert.throws(() => b.set(settings(randomUUID(), pass)), /Unknown/);
  assert.throws(() => b.setDir(id, "relative"));
  assert.equal(b.setDir(id, out).enabled, false);
  for (const over of [
    { hours: 0 },
    { hours: 721 },
    { hours: 1.5 },
    { keep: 0 },
    { keep: 101 },
    { enabled: "yes" },
    { pass: "short" },
    { pass: undefined },
  ])
    assert.throws(() => b.set(settings(id, pass, over)));
  // A folder path from the renderer is ignored.
  const plan = b.set({ ...settings(id, pass), dir: root });
  assert.equal(plan.dir, out);
  assert.equal(plan.remembered, true);
  assert(!JSON.stringify(plan).includes(pass));
  assert(!fs.readFileSync(file, "utf8").includes(pass));
  assert(windows || !(fs.statSync(file).mode & 0o077));

  // Files that retention must never touch.
  const foreign = [
    fileName(other, state.now - 90 * HOUR),
    fileName(id, state.now + 900 * HOUR),
    fileName(id, state.now - 90 * HOUR) + ".old",
    "copy " + fileName(id, state.now - 90 * HOUR),
    "Sugar-" + id.slice(0, 8) + "-20260101-1.sugarbackup",
    "notes.txt",
  ];
  foreign.forEach((f) => fs.writeFileSync(path.join(out, f), "keep"));
  fs.mkdirSync(path.join(out, fileName(id, state.now - 80 * HOUR)));
  const mine = [];
  for (let i = 0; i < 4; i++) {
    await b.tick();
    mine.push(b.get(id).lastFile);
    assert.equal(b.get(id).last, state.now);
    assert.equal(b.get(id).error, null);
    // Not due again yet.
    state.now += 2 * HOUR - 1;
    await b.tick();
    assert.equal(b.get(id).lastFile, mine[i]);
    state.now += 1;
  }
  assert.equal(new Set(mine).size, 4);
  // Three are kept. The one dated in the future counts, but is not older.
  const all = fs.readdirSync(out);
  assert.deepEqual(
    mine.map((f) => all.includes(f)),
    [false, false, true, true],
  );
  for (const f of foreign)
    assert.equal(fs.readFileSync(path.join(out, f), "utf8"), "keep");
  assert(all.includes(fileName(id, Date.UTC(2026, 0, 2, 3, 4, 5) - 80 * HOUR)));
  assert(windows || !(fs.statSync(path.join(out, mine[3])).mode & 0o077));
  const dest = temp();
  assert.equal(await restore(dest, path.join(out, mine[3]), pass), id);

  // Overdue right after a restart, with the remembered password.
  const again = open();
  assert.equal(again.get(id).last, b.get(id).last);
  fs.mkdirSync(path.join(root, ".snap-" + randomUUID()));
  await again.tick();
  assert.notEqual(again.get(id).lastFile, mine[3]);
  assert.deepEqual(leftovers(root), []);
  // Disabled plans rest, but a manual backup still works.
  again.set(settings(id, undefined, { enabled: false }));
  const last = again.get(id).lastFile;
  state.now += 50 * HOUR;
  await again.tick();
  assert.equal(again.get(id).lastFile, last);
  assert.notEqual((await again.now(id)).lastFile, last);
  // Damaged settings never stop the app.
  fs.writeFileSync(file, "{");
  assert.equal(open().get(id), null);
}

async function memoryOnly() {
  for (const over of [
    { isEncryptionAvailable: () => false },
    { getSelectedStorageBackend: () => "basic_text" },
    {
      encryptString() {
        throw Error("locked");
      },
    },
  ]) {
    const { root, out, b, open, file } = setup(),
      id = room(root),
      old = randomUUID(),
      pass = randomUUID();
    b.setDir(id, out);
    assert.equal(b.set(settings(id, old)).remembered, true);
    const weak = open({ safeStorage: keyring(over) });
    assert.equal(weak.set(settings(id, pass)).remembered, false);
    const text = fs.readFileSync(file, "utf8");
    for (const p of [old, pass]) {
      assert(!text.includes(p));
      assert(!text.includes(Buffer.from(p).toString("base64")));
    }
    await weak.tick();
    const name = weak.get(id).lastFile;
    assert.equal(await restore(temp(), path.join(out, name), pass), id);
    // After a restart the password has to be entered again.
    const next = open();
    assert.match(next.get(id).error, /password again/);
    await next.tick();
    assert.equal(next.get(id).lastFile, name);
    await assert.rejects(next.now(id), /password again/);
    assert.equal(next.set(settings(id, pass)).error, null);
  }
}

async function failing() {
  const { root, out, state, b } = setup(),
    id = room(root),
    pass = randomUUID();
  b.setDir(id, out);
  b.set(settings(id, pass, { keep: 1 }));
  await b.tick();
  const first = b.get(id);
  // The drive disappears.
  fs.renameSync(out, out + "-gone");
  state.now += 2 * HOUR;
  let attempts = 0;
  const real = fs.promises.stat;
  fs.promises.stat = (f, ...rest) => {
    if (f === out) attempts++;
    return real(f, ...rest);
  };
  try {
    for (let minute = 0; minute < 60; minute++) {
      await b.tick();
      state.now += 60000;
    }
  } finally {
    fs.promises.stat = real;
  }
  // At 0, 5, 15 and 35 minutes.
  assert.equal(attempts, 4);
  assert.match(b.get(id).error, /folder is not available/);
  assert.equal(b.get(id).last, first.last);
  assert.equal(b.get(id).lastFile, first.lastFile);
  assert(fs.existsSync(path.join(out + "-gone", first.lastFile)));
  assert.deepEqual(leftovers(root), []);
  fs.renameSync(out + "-gone", out);
  await b.tick();
  assert.match(b.get(id).error, /not available/);
  state.now += 15 * 60000;
  await b.tick();
  assert.equal(b.get(id).error, null);
  assert.deepEqual(saved(out), [b.get(id).lastFile]);
}

async function overlap() {
  const { root, out, state, b } = setup(),
    id = room(root),
    pass = randomUUID();
  b.setDir(id, out);
  b.set(settings(id, pass));
  // Not during a manual archive operation.
  state.busy = true;
  await b.tick();
  await assert.rejects(b.now(id), /other backup/);
  assert.deepEqual(saved(out), []);
  state.busy = false;
  // Not while a room starts: the files are copied only afterwards.
  let started;
  const starting = b.hold(() => new Promise((ok) => (started = ok)));
  const job = b.now(id);
  await wait(150);
  assert.deepEqual(leftovers(root), []);
  let live = 0,
    most = 0,
    taken = 0;
  const snapshot = async () => {
    most = Math.max(most, ++live);
    taken++;
    await wait(30);
    const dir = path.join(root, ".snap-" + randomUUID());
    fs.mkdirSync(dir);
    for (const f of fs.readdirSync(root))
      if (f.startsWith(id)) fs.copyFileSync(path.join(root, f), dir + "/" + f);
    live--;
    return dir;
  };
  state.host = { id, snapshot };
  started();
  await starting;
  await job;
  assert.equal(taken, 1);
  // Several requests run one after another and get their own files.
  state.now += 5 * HOUR;
  await Promise.all([b.tick(), b.tick(), b.now(), b.now()]);
  assert.equal(most, 1);
  assert.equal(taken, 4);
  assert.equal(saved(out).length, 3);
  // Stopping mid-snapshot falls back to the files on disk.
  let snapped;
  state.host = {
    id,
    snapshot: () => new Promise((_, no) => (snapped = no)),
  };
  const before = b.get(id).lastFile;
  const interrupted = b.now(id);
  await until(() => snapped, "snapshot");
  state.host = null;
  snapped(Error("Server stopped"));
  assert.notEqual((await interrupted).lastFile, before);
  assert.deepEqual(leftovers(root), []);
  // Closing the app leaves no partial files.
  fs.writeFileSync(path.join(root, id + ".jsonl"), Buffer.alloc(6e7));
  const last = b.now(id);
  last.catch(() => {});
  while (!leftovers(out).length) await wait(1);
  b.close();
  assert.deepEqual([...leftovers(out), ...leftovers(root)], []);
  await assert.rejects(last);
  assert.deepEqual([...leftovers(out), ...leftovers(root)], []);
}

function guest(invite, name, owner, identity) {
  const messages = [];
  const socket = connect(
    invite,
    name,
    (m) => messages.push(m),
    () => messages.push({ type: "closed" }),
    owner,
    identity,
  );
  return {
    ...socket,
    messages,
    take: (type) =>
      until(() => messages.find((m) => m.type === type), "missing " + type),
  };
}
async function open(db, options) {
  const h = await db.host(options);
  running.add(h.child);
  h.child.once("exit", () => running.delete(h.child));
  return h;
}
async function shut(h) {
  h.close();
  await h.exited;
}
async function live() {
  const { root, out, db, state, b } = setup({ clock: Date.now }),
    pass = randomUUID(),
    passphrase = randomUUID(),
    identity = crypto.randomBytes(32).toString("hex");
  const h = (state.host = await open(db, {
    title: "Live",
    port: 47951,
    passphrase,
  }));
  assert.equal(h.id, db.list()[0].id);
  const id = h.id,
    invite = h.invite("127.0.0.1");
  const owner = guest(invite, "Owner", h.owner);
  await owner.take("welcome");
  const limited = await h.direct({
    address: "127.0.0.1",
    seconds: 0,
    uses: 1,
    label: "Once",
  });
  const friend = guest(limited, "Friend", undefined, identity);
  await friend.take("welcome");
  await guest(limited, "Late").take("closed");
  // Replies stay in order, and a refused command affects only itself.
  const burst = await Promise.allSettled([
    h.ticket(60),
    h.ticket({ seconds: -1 }),
    h.ticket({ seconds: 60, uses: 2, label: "x", kind: "internet" }),
    h.ticket(0),
    h.ticket({ seconds: 5, label: "y".repeat(41) }),
    h.snapshot(),
    h.ticket(60),
  ]);
  assert.deepEqual(
    burst.map((r) => r.status === "fulfilled"),
    [true, false, true, false, false, true, true],
  );
  fs.rmSync(burst[5].value, { recursive: true });
  b.setDir(id, out);
  b.set(settings(id, pass));
  let sending = true,
    sent = 0;
  const chat = (async () => {
    while (sending) {
      owner.send({
        type: "chat",
        channel: "general",
        id: randomUUID(),
        text: "Message " + sent++,
      });
      await wait(25);
    }
  })();
  await until(() => sent > 10, "chat");
  const plan = await b.now(),
    middle = sent;
  await b.now(id);
  await until(() => sent > middle + 5, "more chat");
  sending = false;
  await chat;
  assert.equal(plan.title, "Live");
  await until(
    () => friend.messages.filter((m) => m.type === "post").length === sent,
    "every message",
  );
  assert.deepEqual(leftovers(root), []);
  // A reset replaces the secret, the session token and this host's links.
  const token = h.sessionToken;
  let reset = 0;
  h.onLinks(() => reset++);
  const ticket = h.ticket(60);
  owner.send({ type: "resetLinks" });
  await until(() => reset, "links event");
  await ticket;
  assert.notEqual(h.invite("127.0.0.1"), invite);
  assert.notEqual(h.sessionToken, token);
  await guest(invite, "Stranger").take("closed");
  await guest(h.invite("127.0.0.1"), "New").take("welcome");
  // The hosted process may die at any time.
  state.host = null;
  await shut(h);
  await assert.rejects(h.snapshot(), /Server stopped/);
  await assert.rejects(h.ticket(60), /Server stopped/);

  const dest = temp();
  assert.equal(await restore(dest, path.join(out, plan.lastFile), pass), id);
  const moved = await open(rooms(dest), { id, passphrase });
  assert.equal(moved.id, id);
  const welcome = await guest(moved.invite("127.0.0.1"), "A").take("welcome");
  const texts = welcome.history.map((m) => m.text);
  assert(texts.length > 10 && texts.length <= middle);
  assert.deepEqual(
    texts,
    texts.map((_, i) => "Message " + i),
  );
  // Membership travels with the room, so the old link is enough for a friend.
  await guest(invite, "Friend", undefined, identity).take("welcome");
  await guest(invite, "Stranger").take("closed");
  await shut(moved);
}

async function headless() {
  const data = temp(),
    out = path.join(temp(), "copies"),
    pass = randomUUID(),
    file = path.join(temp(), "key");
  fs.writeFileSync(file, pass + "\n");
  const env = {
    ...process.env,
    SUGAR_DATA: data,
    SUGAR_PORT: "47952",
    SUGAR_BACKUP_DIR: out,
    SUGAR_BACKUP_HOURS: "1",
    SUGAR_BACKUP_KEEP: "2",
    SUGAR_BACKUP_FILE: file,
    SUGAR_INVITE_USES: "1",
  };
  const serve = async (more) => {
    const child = spawn(process.execPath, ["server.js"], {
      cwd: __dirname,
      env: { ...env, ...more },
      stdio: ["ignore", "pipe", "pipe"],
    });
    running.add(child);
    let log = "";
    child.stdout.on("data", (d) => (log += d));
    child.stderr.on("data", (d) => (log += d));
    const exit = once(child, "exit").then(([code]) => {
      running.delete(child);
      return code;
    });
    await Promise.race([until(() => log.includes("ready"), "ready"), exit]);
    return { child, exit, log: () => log };
  };
  for (const more of [
    { SUGAR_BACKUP_HOURS: "0" },
    { SUGAR_BACKUP_KEEP: "101" },
    { SUGAR_BACKUP_DIR: "" },
    { SUGAR_BACKUP_FILE: "" },
    { SUGAR_OWNER: "nobody" },
  ]) {
    assert.equal(await (await serve(more)).exit, 1);
    assert.deepEqual(rooms(data).list(), []);
  }
  const identity = crypto.randomBytes(32).toString("hex"),
    uid = crypto
      .createHash("sha256")
      .update(identity)
      .digest("hex")
      .slice(0, 32);
  let s = await serve({ SUGAR_OWNER: uid });
  const direct = path.join(data, "direct.invite");
  const read = () =>
    fs.existsSync(direct) && fs.readFileSync(direct, "utf8").trim();
  const link = read();
  await until(() => fs.existsSync(out) && saved(out).length, "first backup");
  const owner = guest(link, "Admin", undefined, identity);
  await owner.take("welcome");
  await guest(link, "Second").take("closed");
  owner.send({ type: "resetLinks" });
  const next = await until(() => read() !== link && read(), "new invite file");
  await guest(next, "Second").take("welcome");
  s.child.kill("SIGTERM");
  await s.exit;
  assert(!s.log().includes(pass));
  assert.equal(read(), false);
  // Restarting soon does not add another backup.
  const files = saved(out);
  s = await serve();
  await wait(4500);
  assert.deepEqual(saved(out), files);
  s.child.kill("SIGTERM");
  await s.exit;
  const dest = temp();
  await restore(dest, path.join(out, files[0]), pass);
  assert.equal(rooms(dest).list().length, 1);
}

(async () => {
  await oldFormat();
  await schedule();
  await memoryOnly();
  await failing();
  await overlap();
  console.log(
    "Old and new formats, retention, password storage, backoff and overlap passed",
  );
  await live();
  console.log("Live backup during chat, link reset and restore passed");
  // The headless server only ships for Linux.
  if (process.platform !== "linux") return;
  await headless();
  console.log("Headless owner, limited invites and scheduled backups passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => running.forEach((c) => c.kill()));

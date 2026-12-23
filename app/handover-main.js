"use strict";
// Host handover on this computer: keeping a copy as a stand-in, taking over, following
// the server to another computer, and stepping back when two computers host at once.
// The rules live in core/src/handover.rs.
const fs = require("node:fs"),
  path = require("node:path"),
  net = require("node:net"),
  tls = require("node:tls"),
  os = require("node:os");
const { createHash, X509Certificate } = require("node:crypto");
const { rooms } = require("./room"),
  { pack, unpack, publicKey } = require("./internet");
const files = ["social", "admin", "extra", "jsonl", "voice", "json"];
const large = ["jsonl", "voice"];
const valid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha = (data) => createHash("sha256").update(data).digest("hex");
const blockHash = (data) => sha(data).slice(0, 32);
// Known members get in with their identity, so a followed link needs no real secret.
const NOBODY = "0".repeat(64);
// Bytes a second, so that a first copy leaves room for voice and video.
const PACE = 750000;
// A server that only restarts is back within this time.
const PATIENCE = 12000;
const GIVE_UP = 300000;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function writeFile(file, data) {
  fs.writeFileSync(file + ".part", data, { mode: 0o600, flush: true });
  fs.renameSync(file + ".part", file);
}
const pinOf = (config) => sha(Buffer.from(config.cert)).toUpperCase();
const localAddresses = () =>
  Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => !i.internal && i.family === "IPv4")
    .map((i) => i.address);
// Private halves of the addresses that core/src/handover.rs announces.
const linkKey = (seed, uid) => sha("link:" + uid + ":" + seed);
const peerKey = (seed) => sha("peer:" + seed);

async function freePort(wanted) {
  const attempt = (port) =>
    new Promise((ok) => {
      const s = net.createServer();
      s.once("error", () => ok(0));
      s.listen(port, "0.0.0.0", () => {
        const found = s.address().port;
        s.close(() => ok(found));
      });
    });
  return (wanted && (await attempt(wanted))) || attempt(0);
}
// Whether this server answers there. Only it can show the certificate.
function probe(host, port, pin, hello, wait = 5000) {
  return new Promise((ok) => {
    let text = "";
    const done = (value) => {
      clearTimeout(timer);
      s.destroy();
      ok(value);
    };
    const s = tls.connect({ host, port, rejectUnauthorized: false }, () => {
      const cert = s.getPeerCertificate().raw;
      const seen =
        cert &&
        new X509Certificate(cert).fingerprint256.replaceAll(":", "") === pin;
      if (!seen) return done(null);
      if (!hello) return done({});
      s.write(JSON.stringify(hello) + "\n");
    });
    const timer = setTimeout(() => done(null), wait);
    s.setEncoding("utf8");
    s.on("data", (d) => {
      text += d;
      if (!text.includes("\n") && text.length < 5000) return;
      try {
        const m = JSON.parse(text.split("\n")[0]);
        done(["peer", "status"].includes(m?.type) ? m : null);
      } catch {
        done(null);
      }
    });
    s.on("error", () => done(null));
    s.on("close", () => done(null));
  });
}

/* userData: profile folder. links: see internet.js. emit(m): tells the page.
   ended(): the server here moved away. hold(fn): keeps backups off the files. */
function handover({
  userData,
  links,
  emit,
  ended = () => {},
  hold = (fn) => fn(),
  addresses = localAddresses,
  patience = PATIENCE,
  // Finding a new host through a relay takes up to one search of 15 seconds.
  turnTime = 30000,
}) {
  // Someone who hides their address from members keeps it to themselves until they host.
  // The others then find this computer through the relay.
  let hidden = false;
  const roomsRoot = path.join(userData, "rooms"),
    copies = path.join(userData, "standby");
  const folder = (id) => {
    if (!valid.test(id)) throw Error("Invalid server");
    return path.join(copies, id);
  };
  const stateOf = (id) => readJson(path.join(folder(id), "state.json")) || {};
  const note = (id, more) =>
    writeFile(
      path.join(folder(id), "state.json"),
      JSON.stringify({ ...stateOf(id), ...more }),
    );
  const planOf = (root, id) =>
    readJson(path.join(root, id + ".admin"))?.handover;
  const usable = (id) =>
    valid.test(id) &&
    stateOf(id).complete === true &&
    !!readJson(path.join(folder(id), id + ".json"));
  function forget(id) {
    if (hosting?.id === id && hosting.acting) return;
    fs.rmSync(folder(id), { recursive: true, force: true });
  }

  // The connection to the server: {send, me, pin, title}, and what the server last said.
  let line = null,
    state = null,
    sync = null,
    // The server that this window follows after its host is gone.
    trail = null,
    // Started here for a handover, and not opened by the page yet.
    ready = null,
    // The server that runs here: {id, host, acting, plan, root}.
    hosting = null,
    // A cancelled start puts files back, so the next one waits for it.
    undoing = Promise.resolve(),
    searching = 0;
  // Servers that moved away. Their end is not a crash.
  const moved = new WeakSet();
  function discard() {
    const next = ready;
    ready = null;
    if (next)
      undoing = next
        .cancel()
        .catch((e) => console.warn("Could not undo a takeover", e.message));
    return undoing;
  }

  /* ---- The copy on this computer ---- */
  function syncer(id) {
    const { send, title } = line,
      dir = folder(id);
    let over = false,
      hurry = false,
      dirty = true,
      wake = () => {},
      waiting = null;
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    // Block hashes of the two files that are changed in place.
    const known = {};
    const file = (ext) => path.join(dir, id + "." + ext);
    function answer(match, wait = 20000) {
      return new Promise((ok, no) => {
        const timer = setTimeout(() => no(Error("No answer")), wait);
        waiting = {
          match,
          ok: (m) => (clearTimeout(timer), (waiting = null), ok(m)),
          no: (e) => (clearTimeout(timer), (waiting = null), no(e)),
        };
      });
    }
    async function hashes(ext, block) {
      if (known[ext]) return known[ext];
      const list = [];
      if (fs.existsSync(file(ext)))
        for await (const part of fs.createReadStream(file(ext), {
          highWaterMark: block,
        }))
          list.push(blockHash(part));
      return (known[ext] = list);
    }
    // Asks for the blocks that differ, and hands each one on once it is right.
    async function fetchBlocks(ext, wanted, have, take) {
      for (let n = 0; n < wanted.length; ) {
        // Voice messages can wait, the server itself cannot.
        if (over || (hurry && ext === "voice")) throw Error("Stopped");
        if (have[n] === wanted[n]) {
          n++;
          continue;
        }
        let count = 1;
        while (
          count < 8 &&
          n + count < wanted.length &&
          have[n + count] !== wanted[n + count]
        )
          count++;
        const got = new Map(),
          from = n;
        const all = answer((m) => {
          if (m.op === "retry") throw Error("Changed meanwhile");
          if (m.op !== "block" || m.file !== ext) return false;
          got.set(m.n, Buffer.from(m.data, "base64"));
          return got.size === count;
        });
        send({ type: "standby", op: "read", file: ext, from, count });
        await all;
        let bytes = 0;
        for (; n < from + count; n++) {
          const data = got.get(n);
          if (!data || blockHash(data) !== wanted[n])
            throw Error("Changed meanwhile");
          await take(n, data);
          bytes += data.length;
        }
        if (!hurry && count === 8) await sleep((bytes / PACE) * 1000);
      }
    }
    async function copyLarge(ext, { size, blocks }, block) {
      const have = await hashes(ext, block);
      const f = await fs.promises.open(
        file(ext),
        fs.constants.O_RDWR | fs.constants.O_CREAT,
        0o600,
      );
      try {
        await fetchBlocks(ext, blocks, have, async (n, data) => {
          await f.write(data, 0, data.length, n * block);
          have[n] = blocks[n];
        });
        await f.truncate(size);
        have.length = blocks.length;
        await f.sync();
      } catch (e) {
        // Unsure what is on disk now, so look again.
        delete known[ext];
        throw e;
      } finally {
        await f.close();
      }
    }
    async function round(voice = true) {
      dirty = false;
      const listed = answer((m) => {
        if (m.op === "retry") throw Error("Changed meanwhile");
        return m.op === "list";
      });
      send({ type: "standby", op: "list" });
      const { files: list, block } = await listed;
      const fresh = {};
      await copyLarge("jsonl", list.jsonl, block);
      for (const ext of ["social", "admin", "extra", "json"]) {
        const old = fs.existsSync(file(ext))
            ? fs.readFileSync(file(ext))
            : Buffer.alloc(0),
          parts = [];
        for (let at = 0; at < old.length; at += block)
          parts.push(old.subarray(at, at + block));
        const have = parts.map(blockHash),
          { blocks, size } = list[ext];
        if (size === old.length && blocks.every((b, i) => b === have[i]))
          continue;
        await fetchBlocks(ext, blocks, have, (n, data) => (parts[n] = data));
        fresh[ext] = Buffer.concat(parts.slice(0, blocks.length));
      }
      if (over) throw Error("Stopped");
      for (const [ext, data] of Object.entries(fresh))
        if (data.length) writeFile(file(ext), data);
        else fs.rmSync(file(ext), { force: true });
      if (stateOf(id).complete !== true || stateOf(id).title !== title)
        note(id, { complete: true, title, owner: state?.ownerName || "" });
      send({ type: "standby", op: "synced" });
      if (voice) await copyLarge("voice", list.voice, block);
    }
    // Messages that only this computer has, from the time it hosted alone.
    async function contribute() {
      const s = stateOf(id),
        own = path.join(roomsRoot, id + ".jsonl"),
        lines = [];
      if (s.acted) lines.push(...(await after(file("jsonl"), s.base)));
      if (fs.existsSync(own) && s.given !== fs.statSync(own).size)
        lines.push(...(await after(own, state?.base || 0)));
      let part = [],
        size = 0;
      const flush = async () => {
        if (!part.length) return;
        const merged = answer((m) => {
          if (m.op === "retry") throw Error("Not merged");
          return m.op === "merged";
        });
        send({ type: "standby", op: "merge", posts: part });
        await merged;
        part = [];
        size = 0;
      };
      for (const post of lines) {
        const bytes = Buffer.byteLength(JSON.stringify(post));
        if (bytes > 60000) continue;
        if (size + bytes > 80000) await flush();
        part.push(post);
        size += bytes;
      }
      await flush();
      note(id, {
        acted: false,
        given: fs.existsSync(own) ? fs.statSync(own).size : 0,
      });
    }
    async function run() {
      const config = readJson(file("json"));
      const port = await freePort(stateOf(id).port || config?.port || 47820);
      if (over) return;
      note(id, { port });
      send({
        type: "handover",
        op: "routes",
        addresses: hidden ? [] : addresses(),
        port,
      });
      let given = false;
      while (!over) {
        try {
          if (!given) await contribute();
          given = true;
          await round();
        } catch (e) {
          if (over || hurry) return;
          dirty = true;
          if (e.code) console.warn("The server copy failed", e.code);
          await sleep(2000);
        }
        if (over) return;
        await Promise.race([sleep(1000), new Promise((r) => (wake = r))]);
        if (!dirty && !hurry && !over) await new Promise((r) => (wake = r));
        if (hurry) return;
      }
    }
    const work = run().catch((e) =>
      console.warn("The server copy stopped", e.message),
    );
    return {
      id,
      receive(m) {
        if (m.op === "dirty") {
          dirty = true;
          wake();
          return;
        }
        if (!waiting) return;
        try {
          if (waiting.match(m)) waiting.ok(m);
        } catch (e) {
          waiting?.no(e);
        }
      },
      // The host waits for this last round.
      async finish() {
        hurry = true;
        wake();
        waiting?.no(Error("Hurry"));
        await work;
        for (let left = 5; ; left--)
          try {
            await round(false);
            break;
          } catch (e) {
            if (over || !left) throw e;
            await sleep(300);
          }
        return fs.statSync(file("jsonl")).size;
      },
      stop() {
        over = true;
        wake();
        waiting?.no(Error("Stopped"));
      },
      done: work,
    };
  }
  async function after(file, from) {
    let size = 0;
    try {
      size = fs.statSync(file).size;
    } catch {}
    if (!Number.isInteger(from) || from >= size) return [];
    const f = await fs.promises.open(file);
    try {
      const data = Buffer.alloc(Math.min(size - from, 20000000));
      await f.read(data, 0, data.length, from);
      return data
        .toString()
        .split("\n")
        .flatMap((l) => {
          try {
            const p = JSON.parse(l);
            return p.type === "post" ? [p] : [];
          } catch {
            return [];
          }
        });
    } finally {
      await f.close();
    }
  }

  /* ---- Starting a copy ---- */
  // The owner's own files are replaced by the newer copy. The old ones stay beside them.
  function bringHome(id) {
    const old = path.join(roomsRoot, ".before-" + id),
      moved = [];
    const from = (ext) => path.join(folder(id), id + "." + ext),
      to = (ext) => path.join(roomsRoot, id + "." + ext),
      kept = (ext) => path.join(old, id + "." + ext);
    fs.rmSync(old, { recursive: true, force: true });
    fs.mkdirSync(old, { recursive: true, mode: 0o700 });
    const back = () => {
      for (const ext of files) fs.rmSync(to(ext), { force: true });
      for (const ext of moved) fs.renameSync(kept(ext), to(ext));
      moved.length = 0;
    };
    try {
      for (const ext of [...files].reverse())
        if (fs.existsSync(to(ext))) {
          fs.renameSync(to(ext), kept(ext));
          moved.push(ext);
        }
      moved.reverse();
      for (const ext of files)
        if (fs.existsSync(from(ext))) fs.copyFileSync(from(ext), to(ext));
    } catch (e) {
      back();
      throw e;
    }
    return back;
  }
  async function launch(id, owner) {
    await undoing;
    const { port } = stateOf(id);
    let undo = null;
    const root = owner ? roomsRoot : folder(id);
    if (owner) undo = await hold(() => bringHome(id));
    const base = (() => {
      try {
        return fs.statSync(path.join(root, id + ".jsonl")).size;
      } catch {
        return 0;
      }
    })();
    const options = { id, handover: true, acting: !owner };
    const open = (listen) => rooms(root).host({ ...options, listen });
    let host;
    try {
      host = await open(await freePort(port)).catch(() => open(0));
    } catch (e) {
      undo?.();
      throw e;
    }
    // After a restart, the messages since the takeover still count.
    if (!owner && !stateOf(id).acted) note(id, { acted: true, base });
    return {
      id,
      host,
      acting: !owner,
      root,
      async cancel() {
        host.close();
        await host.exited;
        undo?.();
        if (!owner) note(id, { acted: false });
      },
    };
  }

  /* ---- Messages from the server ---- */
  async function prepare() {
    const mine = sync,
      own = line,
      owner = state?.you === "owner";
    let next = null;
    try {
      const log = await mine.finish();
      if (line !== own) return;
      next = await launch(mine.id, owner);
      if (line !== own || mine.cancelled) throw Error("Cancelled");
      ready = next;
      own.send({ type: "handover", op: "prepared", log });
    } catch (e) {
      console.warn("Could not take over", e.message);
      if (ready === next) await discard();
      else await next?.cancel();
      if (line !== own) return;
      own.send({ type: "handover", op: "failed" });
      restart();
    }
  }
  function restart() {
    sync?.stop();
    sync = line && state ? syncer(state.id) : null;
  }
  async function cancel() {
    if (sync) sync.cancelled = true;
    if (!ready) return;
    await discard();
    if (line) restart();
  }
  async function go(tail) {
    if (!ready) return;
    const { id, host } = ready;
    try {
      if (Array.isArray(tail) && tail.length)
        await host.request({ type: "handover", op: "merge", posts: tail });
    } catch (e) {
      console.warn("Some messages did not move", e.message);
    }
    // The old host closes, so there is nobody to look out for.
    if (ready) ready.clear = ready.settled = true;
    emit({ type: "closed", follow: { open: { id }, name: "" } });
  }
  function update(m) {
    state = m;
    if (hosting) {
      if (m.on) supervise();
      return;
    }
    const wanted = m.on && (m.you === "ready" || m.you === "owner");
    if (wanted && !sync) sync = syncer(m.id);
    if (!wanted) {
      sync?.stop();
      const old = sync;
      sync = null;
      // No longer a stand-in, so the copy goes.
      if (m.you !== "asked" && valid.test(m.id))
        Promise.resolve(old?.done).then(() => sync || forget(m.id));
    }
  }
  // True when the page does not need to see this message.
  function receive(m) {
    if (m.type === "standby") {
      sync?.receive(m);
      return true;
    }
    if (m.type !== "handover") return false;
    if (!m.op) update(m);
    else if (m.op === "prepare" && sync) prepare();
    else if (m.op === "cancel") cancel();
    else if (m.op === "go") go(m.tail);
    else if (m.op === "moved") {
      trail = { ...memory(), to: m.to, name: m.name };
      return true;
    } else if (m.op === "closed" && state) state.closed = true;
    return !!m.op && m.op !== "closed";
  }
  function connected({ send, me, pin, title, invite }) {
    line = { send, me, pin, title, invite };
    trail = null;
    // The files are home again. The copy has served its purpose.
    if (hosting && !hosting.acting) forget(hosting.id);
  }
  // What is needed to find the server again.
  const memory = () => ({
    since: Date.now(),
    id: state?.id,
    pin: line?.pin,
    me: line?.me,
    routes: state?.routes || [],
    hosting: state?.hosting,
    // Can be an address that only this person knows, such as a host name.
    invite: line?.invite,
  });
  function disconnected() {
    sync?.stop();
    const old = sync;
    sync = null;
    // Started for a handover that the old host never finished.
    if (!hosting) discard();
    line = null;
    return old?.done;
  }
  // Called when the connection ended by itself. Where the page can look for the server.
  function lost(reason) {
    if (!line && trail) return { name: trail.name || "" };
    if (!line || !state?.on || state.closed) {
      const closed = state?.closed && line ? state.hostingName : null;
      state = null;
      disconnected();
      return closed == null ? null : { closed };
    }
    trail ??= memory();
    const name = trail.name || "";
    disconnected();
    state = null;
    return { name, reason };
  }

  /* ---- Finding the server ---- */
  function routesFrom(plan) {
    return [plan.owner, ...plan.helpers.filter((h) => h.ready).map((h) => h.id)]
      .filter(Boolean)
      .map((id) => ({
        id,
        ...plan.routes?.[id],
        key: publicKey(linkKey(plan.seed, id)),
        relay: plan.relay,
      }));
  }
  const direct = (r) =>
    r.port ? (r.addresses || []).map((host) => ({ host, port: r.port })) : [];
  const linked = (r) =>
    /^[a-f0-9]{64}$/.test(r.key || "") && Number.isInteger(r.relay);
  // The first address where the server answers, as an invite.
  const search = async (...where) => (await locate(...where))?.invite || null;
  // The same with the answer to "hello".
  function locate(routes, pin, wait, invite, hello = null) {
    const tries = [];
    const peer = invite && unpack(invite),
      at = /^sugar:\/\/([\w.-]+):(\d+)\//.exec(peer ? "" : invite || "");
    if (peer && !routes.some((r) => r.key === peer.key && linked(r)))
      routes = [...routes, peer];
    const attempt = (host, port, invite) =>
      probe(host, port, pin, hello, Math.min(wait, 5000)).then(
        (answer) => answer && { invite, answer },
      );
    if (at) tries.push(attempt(at[1], Number(at[2]), invite));
    for (const r of routes) {
      for (const { host, port } of direct(r))
        tries.push(
          attempt(host, port, `sugar://${host}:${port}/${pin}/${NOBODY}`),
        );
      if (linked(r))
        tries.push(
          links.reach(r, wait).then(async (found) => {
            if (!found) return null;
            const invite = pack(r, `sugar://-:0/${pin}/${NOBODY}`);
            try {
              return hello
                ? await attempt("127.0.0.1", found.port, invite)
                : { invite };
            } finally {
              found.stop();
            }
          }),
        );
    }
    return Promise.any(
      tries.map((t) => t.then((v) => v || Promise.reject(Error("Offline")))),
    ).catch(() => null);
  }
  /* Looks for the server until someone hosts it, or this computer should.
     Returns options for "start", or null. */
  async function follow() {
    const t = trail,
      turn = ++searching;
    if (!t) return null;
    const active = () => turn === searching && trail === t;
    const mine = t.routes.findIndex((r) => r.id === t.me);
    const others = t.routes.filter((r) => r.id !== t.me);
    const gone = (id) => id === t.hosting && !!t.to;
    // Everyone before this computer in the list, except the host that is gone.
    const ahead = t.routes
      .slice(0, Math.max(0, mine))
      .filter((r) => r.id !== t.hosting).length;
    const claims = mine >= 0 && !t.to && usable(t.id);
    while (active() && Date.now() - t.since < GIVE_UP) {
      const age = Date.now() - t.since;
      const list = others.filter((r) => !gone(r.id) || age > 20000);
      const started = Date.now();
      const old = !t.to || age > 20000 ? t.invite : null;
      const invite = await search(list, t.pin, 15000, old);
      if (!active()) return null;
      if (invite) return { invite };
      // Someone who was asked to host may fail too. Then everyone starts over.
      if (t.to && age > 45000) t.to = null;
      if (
        (claims || (mine >= 0 && !t.to && usable(t.id))) &&
        Date.now() - t.since > patience + ahead * turnTime
      )
        try {
          const next = await launch(t.id, mine === 0);
          if (!active()) {
            await next.cancel();
            return null;
          }
          ready = next;
          return { id: t.id };
        } catch (e) {
          console.warn("Could not take over", e.message);
        }
      await sleep(Math.max(500, 2500 - (Date.now() - started)));
    }
    if (active()) trail = null;
    return null;
  }
  // A stand-in opens a server from the start screen, without a connection before.
  function open(id, explicit = false) {
    if (!usable(id)) throw Error("This copy is not complete");
    const root = folder(id),
      plan = planOf(root, id),
      config = readJson(path.join(root, id + ".json"));
    if (!plan) throw Error("This copy is not complete");
    const pin = pinOf(config);
    trail = {
      since: Date.now(),
      id,
      pin,
      me: identityOf(pin),
      routes: routesFrom(plan),
      hosting: null,
    };
    return find(explicit);
  }
  async function find(explicit) {
    const t = trail;
    const invite = await search(
      t.routes.filter((r) => r.id !== t.me),
      t.pin,
      10000,
    );
    if (trail !== t) return null;
    if (invite) return { invite };
    if (!explicit) return { nobody: true };
    ready = await launch(t.id, t.routes[0]?.id === t.me);
    return { id: t.id };
  }
  function identityOf(pin) {
    try {
      const secret = fs.readFileSync(
        path.join(userData, "identity-" + pin),
        "utf8",
      );
      return sha(secret).slice(0, 32);
    } catch {
      return "";
    }
  }
  // Before the owner hosts again: someone may be standing in right now.
  async function elsewhere(id) {
    if (!valid.test(id)) return null;
    const plan = planOf(roomsRoot, id);
    if (!plan?.helpers?.length) return null;
    const config = readJson(path.join(roomsRoot, id + ".json"));
    if (!config) return null;
    return search(
      routesFrom(plan).filter((r) => r.id !== plan.owner),
      pinOf(config),
      8000,
    );
  }

  // Servers whose files are on this computer: {id, pin, routes}. The routes lead to
  // the others who may host it right now.
  function kept() {
    const own = new Set();
    const read = (root, id) => {
      const config = readJson(path.join(root, id + ".json"));
      if (!valid.test(id) || !Array.isArray(config?.cert) || own.has(id))
        return [];
      own.add(id);
      const pin = pinOf(config),
        plan = planOf(root, id);
      if (!plan?.helpers?.length) return [{ id, pin, routes: [] }];
      const me = root === roomsRoot ? plan.owner : identityOf(pin);
      return [{ id, pin, routes: routesFrom(plan).filter((r) => r.id !== me) }];
    };
    const names = (dir) => {
      try {
        return fs.readdirSync(dir);
      } catch {
        return [];
      }
    };
    return [
      ...names(roomsRoot)
        .filter((f) => f.endsWith(".json"))
        .flatMap((f) => read(roomsRoot, f.slice(0, -5))),
      ...names(copies).flatMap((id) =>
        usable(id) ? read(folder(id), id) : [],
      ),
    ];
  }

  /* ---- While this computer hosts ---- */
  // A server that was started for a handover, or null to start it as usual.
  async function claimed(id) {
    if (ready?.id === id) {
      const next = ready;
      ready = null;
      return next;
    }
    // The server of a stand-in that has to restart.
    if (hosting?.id === id && hosting.acting) return launch(id, false);
    return null;
  }
  function hosted(host, options = {}) {
    clearTimeout(hosting?.timer);
    const id = host.id;
    hosting = { id, host, acting: false, root: roomsRoot, ...options };
    const mine = hosting;
    mine.links = new Map();
    mine.wait = 5000;
    mine.since = Date.now();
    host.onEvent(async (m) => {
      if (m.event === "rival") check(mine);
      if (m.event === "stayed") mine.moved?.reject(Error(m.message));
      if (m.event === "moved") {
        mine.over = true;
        clearTimeout(mine.timer);
        // Everyone gets a last message before the server ends.
        await sleep(mine.moved ? 1500 : 2500);
        stopLinks(mine);
        moved.add(host);
        ended(host);
        host.close();
        await host.exited;
        const leaving = mine.moved;
        if (hosting === mine) hosting = null;
        leaving?.resolve();
        if (!mine.quiet) emit({ type: "closed", follow: moving(m.to) });
      }
    });
    host.exited.then(() => mine.over || stopLinks(mine));
  }
  function moving(to) {
    trail = { ...(trail || memory()), to };
    return { name: trail.name || "" };
  }
  function stopLinks(mine) {
    for (const l of mine.links.values()) l.stop();
    mine.links.clear();
    for (const l of mine.older || []) l.stop();
    mine.older = [];
  }
  // Keeps the fixed addresses online, and looks for a second host now and then.
  function supervise() {
    const mine = hosting;
    if (!mine || mine.over) return;
    const plan = planOf(mine.root, mine.id);
    if (!plan?.helpers?.length) return stopLinks(mine);
    const me = line?.me || mine.me;
    if (!me) return;
    mine.me = me;
    if (mine.seed !== plan.seed) {
      // Someone lost their place. Guests on the old address stay until they reconnect.
      mine.older = [...(mine.older || []), ...mine.links.values()];
      mine.links = new Map();
      mine.seed = plan.seed;
    }
    // Old invites lead to the owner's address. A stand-in answers there too, but only
    // once it is certain that the owner does not.
    const wanted = mine.acting && mine.clear ? [me, plan.owner] : [me];
    for (const uid of new Set(wanted)) {
      if (mine.links.has(uid)) continue;
      const link = links.keep(
        mine.host.port,
        linkKey(plan.seed, uid),
        plan.relay,
      );
      mine.links.set(uid, link);
      if (uid === me)
        link.online.then((peer) => {
          if (!peer || hosting !== mine) return;
          mine.reachable = true;
          report(peer);
        });
    }
    report();
    const online = (state?.helpers || []).filter((h) => h.online).length;
    // A stand-in that dropped out could be hosting by now.
    if (online < (mine.online || 0)) mine.wait = 5000;
    mine.online = online;
    if (!mine.timer) again(mine);
  }
  function report(peer) {
    line?.send({
      type: "handover",
      op: "routes",
      addresses: addresses(),
      port: hosting.host.port,
      relay: peer?.relay,
    });
  }
  function again(mine) {
    clearTimeout(mine.timer);
    mine.timer = setTimeout(() => {
      mine.timer = null;
      check(mine).finally(() => {
        // Alone after a takeover: perhaps only this computer lost its network.
        mine.wait = Math.min(mine.wait * 2, mine.alone ? 15000 : 120000);
        if (hosting === mine && !mine.over) again(mine);
      });
    }, mine.wait);
    mine.timer.unref?.();
  }
  // Two computers can host after a network failure. One of them steps back.
  async function check(mine) {
    if (mine.checking || mine.over) return;
    mine.checking = true;
    try {
      const plan = planOf(mine.root, mine.id);
      if (!plan?.helpers?.length || !mine.me) return;
      const pin = mine.host.invite("-").split("/")[3];
      const here = new Set(
        (state?.helpers || []).filter((h) => h.online).map((h) => h.id),
      );
      // An owner who is a member here cannot be hosting somewhere else.
      if (state?.away?.online) here.add(plan.owner);
      const own = await mine.host.request({
        type: "handover",
        op: "standing",
      });
      const hello = { ...own, peer: peerKey(plan.seed) };
      delete hello.type;
      if (!mine.acting || own.members) mine.settled = true;
      mine.alone = !mine.settled && Date.now() - mine.since < 300000;
      if (!mine.settled && mine.links.has(plan.owner)) {
        // The owner's address leads back here until this computer lets go of it.
        mine.clear = false;
        mine.links.get(plan.owner).stop();
        mine.links.delete(plan.owner);
        await sleep(500);
      }
      const reachable = mine.reachable;
      const away = routesFrom(plan).filter(
        (r) => r.id !== mine.me && !here.has(r.id),
      );
      const answers = await Promise.all(
        away.map(async (r) => {
          for (const { host, port } of direct(r)) {
            const a = await probe(host, port, pin, hello, 3000);
            if (a) return a;
          }
          if (!linked(r) || mine.links.has(r.id)) return null;
          const found = await links.reach(r, 15000);
          if (!found) return null;
          const a = await probe("127.0.0.1", found.port, pin, hello);
          found.stop();
          return a;
        }),
      );
      for (const rival of answers) {
        if (!rival || rival.hosting === mine.me) continue;
        if (mine.over || hosting !== mine) return;
        const { loses } = await mine.host.request({
          type: "handover",
          op: "standing",
          rival,
        });
        if (!loses) continue;
        console.warn("Another computer hosts this server. Stepping back.");
        await mine.host.request({
          type: "handover",
          op: "yield",
          to: rival.hosting,
        });
        return;
      }
      if (reachable && !answers.some((a) => a?.hosting === plan.owner))
        mine.clear = true;
    } catch (e) {
      console.warn("Could not look for a second host", e.message);
    } finally {
      mine.checking = false;
      if (hosting === mine) supervise();
    }
  }
  // Who could take over at once, the owner first.
  const successor = () => {
    if (!hosting || hosting.over || !state?.on) return null;
    if (state.away?.online && state.away.copied) return state.away;
    return (state.helpers || []).find(
      (h) => h.online && h.copied && h.id !== line?.me,
    );
  };
  // Hands the server over, for example before this computer leaves.
  async function give(to, leaving = false) {
    const mine = hosting;
    if (!mine || mine.over) throw Error("Start hosting first");
    if (!mine.moved) {
      const p = (mine.moved = Promise.withResolvers());
      p.promise.catch(() => {}).finally(() => (mine.moved = null));
    }
    mine.quiet = leaving;
    const { promise, reject } = mine.moved;
    mine.host
      .request({ type: "handover", op: "give", to })
      .catch((e) => reject(e));
    try {
      await promise;
    } catch (e) {
      mine.quiet = false;
      throw e;
    }
  }
  // Closed on purpose. Nobody takes over.
  async function close() {
    const mine = hosting;
    if (!mine || mine.over || !state?.on) return;
    await Promise.race([
      mine.host.request({ type: "handover", op: "close" }).catch(() => {}),
      sleep(1000),
    ]);
    // Guests still have to read it.
    await sleep(300);
  }
  function stop() {
    searching++;
    sync?.stop();
    sync = line = state = null;
    const mine = hosting;
    if (mine) {
      clearTimeout(mine.timer);
      stopLinks(mine);
      mine.over = true;
      hosting = null;
    }
  }
  return {
    receive,
    connected,
    disconnected,
    lost,
    follow,
    open,
    search,
    locate,
    kept,
    elsewhere,
    claimed,
    hosted,
    successor,
    give,
    close,
    stop,
    giveUp() {
      searching++;
      trail = null;
      discard();
    },
    // Kicked or banned, so the copy goes too.
    removed() {
      const id = state?.id;
      const work = disconnected();
      state = null;
      if (id) Promise.resolve(work).then(() => forget(id));
    },
    hide(on) {
      if (hidden === on) return;
      hidden = on;
      const port = sync && state?.id && stateOf(state.id).port;
      if (port)
        line?.send({
          type: "handover",
          op: "routes",
          addresses: hidden ? [] : addresses(),
          port,
        });
    },
    movedAway: (host) => moved.has(host),
    // The link that newcomers get. It stays the same on every computer.
    front() {
      const plan = hosting && planOf(hosting.root, hosting.id);
      return (plan && hosting.links.get(plan.owner)?.online) || null;
    },
    acting: () => (hosting?.acting ? hosting.id : null),
    list() {
      let ids = [];
      try {
        ids = fs.readdirSync(copies);
      } catch {}
      return ids
        .filter(
          (id) =>
            usable(id) && !fs.existsSync(path.join(roomsRoot, id + ".json")),
        )
        .map((id) => ({
          id,
          title: String(stateOf(id).title || "Server"),
          owner: String(stateOf(id).owner || ""),
        }));
    },
    forget: (id) => forget(id),
  };
}
module.exports = { handover, probe, NOBODY, linkKey, peerKey };

"use strict";
// Scheduled encrypted room backups. Electron is injected so the headless host
// and the tests share this file.
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { pack, ext } = require("./archive");
const MINUTE = 60000,
  HOUR = 60 * MINUTE,
  longest = 6 * HOUR;
const between = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
// UTC keeps the names in order across time zones and clock changes.
const stamp = (time) =>
  new Date(time)
    .toISOString()
    .slice(0, 19)
    .replace(/[-:]/g, "")
    .replace("T", "-");
const fileName = (id, time) =>
  "Sugar-" + id.slice(0, 8) + "-" + stamp(time) + ".sugarbackup";
const pattern = (id) =>
  new RegExp("^Sugar-" + id.slice(0, 8) + "-\\d{8}-\\d{6}\\.sugarbackup$");
async function own(dir, id) {
  const match = pattern(id);
  return (await fs.promises.readdir(dir, { withFileTypes: true }))
    .filter((f) => f.isFile() && match.test(f.name))
    .map((f) => f.name)
    .sort();
}
// Only files older than the new backup, and only as many as exceed the limit.
async function trim(dir, id, keep, newest) {
  const files = await own(dir, id),
    older = files.filter((f) => f < newest);
  for (const f of older.slice(0, Math.max(0, files.length - keep)))
    await fs.promises.unlink(path.join(dir, f));
}
// Time of the newest existing backup, for hosts without saved plans.
async function latest(dir, id) {
  const name = (await own(dir, id)).pop();
  if (!name) return null;
  const d = name.slice(15, 30);
  const time = Date.parse(
    `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(9, 11)}:${d.slice(11, 13)}:${d.slice(13)}Z`,
  );
  return Number.isNaN(time) ? null : time;
}
function readable(e) {
  if (e.code === "ENOSPC" || e.code === "EDQUOT")
    return "There is not enough free space for the backup.";
  if (["EACCES", "EPERM", "EROFS"].includes(e.code))
    return "Sugar cannot write to the backup folder.";
  return e.code ? "Backup failed (" + e.code + ")." : e.message;
}
const missingPass = "Enter the backup password again to resume backups.";
/* root: rooms folder. file: saved plans, or omitted to keep them in memory.
   list(): known rooms. host(): the running host object or null.
   busy(): true during a manual archive operation. */
function backups({
  root,
  file,
  list,
  host = () => null,
  busy = () => false,
  safeStorage,
  clock = Date.now,
  platform = process.platform,
  staleAfter = 0,
  onError = () => {},
}) {
  const plans = new Map(),
    passwords = new Map(),
    failures = new Map();
  let timers = [],
    closing = false,
    ticking = false,
    current = {};
  // Runs one at a time.
  let queue = Promise.resolve();
  const serial = (fn) => {
    const job = queue.then(fn);
    queue = job.catch(() => {});
    return job;
  };
  // Held while a room starts or stops, and while a stopped room is copied.
  let disk = Promise.resolve();
  const hold = (fn) => {
    const job = disk.then(fn);
    disk = job.catch(() => {});
    return job;
  };
  function load() {
    if (!file || !fs.existsSync(file)) return;
    let saved;
    try {
      saved = JSON.parse(fs.readFileSync(file, "utf8")).plans;
      if (!Array.isArray(saved)) throw Error();
    } catch {
      try {
        fs.renameSync(file, file + ".damaged");
      } catch {}
      return;
    }
    for (const p of saved) {
      if (
        typeof p?.id !== "string" ||
        !between(p.hours, 1, 720) ||
        !between(p.keep, 1, 100) ||
        (p.dir !== null &&
          (typeof p.dir !== "string" || !path.isAbsolute(p.dir)))
      )
        continue;
      const text = (v) => (typeof v === "string" ? v : null);
      plans.set(p.id, {
        id: p.id,
        enabled: p.enabled === true && !!p.dir,
        hours: p.hours,
        keep: p.keep,
        dir: p.dir,
        last: Number.isFinite(p.last) ? p.last : null,
        lastFile: text(p.lastFile),
        error: text(p.error),
        pass: text(p.pass),
      });
    }
  }
  function persist() {
    if (!file) return;
    const tmp = file + ".tmp";
    fs.rmSync(tmp, { force: true });
    const fd = fs.openSync(tmp, "wx", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify({ plans: [...plans.values()] }));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  }
  // Replace a plan only once it is on disk.
  function store(plan) {
    const before = plans.get(plan.id);
    plans.set(plan.id, plan);
    try {
      persist();
    } catch (e) {
      if (before) plans.set(plan.id, before);
      else plans.delete(plan.id);
      throw Error("Backup settings could not be saved. " + readable(e));
    }
  }
  function seal(pass) {
    try {
      if (
        !file ||
        !safeStorage?.isEncryptionAvailable() ||
        (platform === "linux" &&
          ["basic_text", "unknown"].includes(
            safeStorage.getSelectedStorageBackend(),
          ))
      )
        return null;
      return safeStorage.encryptString(pass).toString("base64");
    } catch {
      return null;
    }
  }
  function password(plan) {
    if (passwords.has(plan.id)) return passwords.get(plan.id);
    if (!plan.pass) return null;
    try {
      return safeStorage.decryptString(Buffer.from(plan.pass, "base64"));
    } catch {
      return null;
    }
  }
  const room = (id) => list().find((r) => r.id === id);
  function known(id) {
    const r = room(id);
    if (!r || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
      throw Error("Unknown server");
    return r;
  }
  const fresh = (id) => ({
    id,
    enabled: false,
    hours: 24,
    keep: 7,
    dir: null,
    last: null,
    lastFile: null,
    error: null,
    pass: null,
  });
  function get(id = host()?.id) {
    const p = plans.get(id),
      r = p && room(id);
    if (!r) return null;
    const { enabled, hours, keep, dir, last, lastFile, error } = p;
    return {
      id,
      title: r.title,
      enabled,
      hours,
      keep,
      dir,
      last,
      lastFile,
      error: enabled && !password(p) ? missingPass : error,
      remembered: !!p.pass,
    };
  }
  function set({ id, enabled, hours, keep, pass } = {}) {
    known(id);
    if (typeof enabled !== "boolean") throw Error("Invalid backup settings");
    if (!between(hours, 1, 720))
      throw Error("Choose between 1 and 720 hours between backups.");
    if (!between(keep, 1, 100)) throw Error("Keep between 1 and 100 backups.");
    const p = plans.get(id) || fresh(id),
      next = { ...p, enabled, hours, keep };
    if (pass !== undefined && pass !== null && pass !== "") {
      if (typeof pass !== "string" || pass.length < 10 || pass.length > 1000)
        throw Error("Use at least 10 characters for the backup password.");
      // Without a real keyring the old saved password must go as well.
      next.pass = seal(pass);
    } else pass = null;
    if (enabled && !next.dir) throw Error("Choose a backup folder first.");
    if (enabled && !pass && !password(p))
      throw Error("Enter a backup password of at least 10 characters.");
    store(next);
    if (pass) {
      if (next.pass) passwords.delete(id);
      else passwords.set(id, pass);
    }
    failures.delete(id);
    return get(id);
  }
  function setDir(id, dir) {
    known(id);
    if (typeof dir !== "string" || !path.isAbsolute(dir))
      throw Error("Invalid backup folder");
    store({ ...(plans.get(id) || fresh(id)), dir, error: null });
    failures.delete(id);
    return get(id);
  }
  // Headless hosts configure one plan from the environment instead of a file.
  function adopt(id, { dir, hours, keep, pass, last = null }) {
    plans.set(id, { ...fresh(id), enabled: true, dir, hours, keep, last });
    passwords.set(id, pass);
  }
  // A private copy of the room: from the live host, or from its files.
  async function stage(id) {
    for (let n = 0; n < 3 && !closing; n++) {
      const live = host();
      if (live?.id === id) {
        try {
          return await live.snapshot();
        } catch (e) {
          // The room was stopped meanwhile. Its files are free to copy.
          if (host() === live) throw e;
          continue;
        }
      }
      const dir = await hold(async () => {
        if (closing || host()?.id === id) return null;
        const to = path.join(root, ".snap-" + crypto.randomUUID());
        await fs.promises.mkdir(to, { mode: 0o700 });
        try {
          for (const e of ext) {
            const from = path.join(root, id + "." + e);
            if (fs.existsSync(from))
              await fs.promises.copyFile(from, path.join(to, id + "." + e));
          }
          return to;
        } catch (e) {
          await fs.promises.rm(to, { recursive: true, force: true });
          throw e;
        }
      });
      if (dir) return dir;
    }
    throw Error("The server was starting or stopping. Try again.");
  }
  async function backup(plan, pass) {
    const { id, dir, keep } = plan;
    const info = await fs.promises.stat(dir).catch(() => null);
    if (!info?.isDirectory())
      throw Error(
        "The backup folder is not available. Reconnect the drive or choose another folder.",
      );
    let time = clock();
    const started = time;
    // One fixed name, so a crash never leaves more than one behind.
    const partial = path.join(
      dir,
      ".Sugar-" + id.slice(0, 8) + ".sugarbackup.partial",
    );
    try {
      current.stage = await stage(id);
      await fs.promises.rm(partial, { force: true });
      current.partial = partial;
      await pack(current.stage, id, partial, pass);
      while (fs.existsSync(path.join(dir, fileName(id, time)))) time += 1000;
      const name = fileName(id, time);
      if (closing) throw Error("Sugar closed during the backup.");
      await fs.promises.rename(partial, path.join(dir, name));
      let error = null;
      try {
        await trim(dir, id, keep, name);
      } catch {
        error = "Backup saved, but older backups could not be removed.";
      }
      return { last: started, lastFile: name, error };
    } finally {
      const { stage: copy, partial: rest } = current;
      current = {};
      if (rest) await fs.promises.rm(rest, { force: true }).catch(() => {});
      if (copy)
        await fs.promises
          .rm(copy, { recursive: true, force: true })
          .catch(() => {});
    }
  }
  const run = (id, scheduled) =>
    serial(async () => {
      if (closing) throw Error("Sugar is closing.");
      if (busy()) throw Error("Finish the other backup operation first.");
      known(id);
      const plan = plans.get(id);
      // Settings may have changed while waiting.
      if (scheduled && !due(plan)) return;
      if (!plan?.dir) throw Error("Choose a backup folder first.");
      const pass = password(plan);
      if (!pass) throw Error(missingPass);
      let result, failure;
      try {
        result = await backup(plan, pass);
        failures.delete(id);
      } catch (e) {
        if (closing) throw e;
        failure = readable(e);
        const count = (failures.get(id)?.count || 0) + 1;
        const wait = Math.min(
          longest,
          5 * MINUTE * 2 ** Math.min(count - 1, 9),
        );
        failures.set(id, { count, retry: clock() + wait });
        result = { error: failure };
      }
      // Keep settings edited during the run. The backup itself stands even
      // if this file cannot be written, so remember the result regardless.
      plans.set(id, { ...plans.get(id), ...result });
      try {
        persist();
      } catch {}
      if (failure) throw Error(failure);
      return get(id);
    });
  function due(p) {
    if (!p?.enabled || !p.dir || !password(p)) return false;
    const now = clock(),
      retry = failures.get(p.id)?.retry;
    if (retry > now && retry - now <= longest) return false;
    return p.last === null || p.last > now || now - p.last >= p.hours * HOUR;
  }
  // Copies left by a crash. While hosting, only with a staleAfter margin.
  const clean = (hosting = false) =>
    hold(async () => {
      if (host() && !hosting) return;
      for (const name of await fs.promises.readdir(root)) {
        if (!/^\.snap-[a-f0-9-]{36}$/.test(name)) continue;
        const dir = path.join(root, name);
        const info = await fs.promises.lstat(dir).catch(() => null);
        if (info && (!staleAfter || Date.now() - info.mtimeMs >= staleAfter))
          await fs.promises.rm(dir, { recursive: true, force: true });
      }
    });
  async function tick() {
    if (ticking || closing || busy()) return;
    ticking = true;
    try {
      if (!host()) await serial(() => clean()).catch(() => {});
      const ids = new Set(list().map((r) => r.id));
      for (const p of [...plans.values()]) {
        if (closing || busy()) break;
        if (ids.has(p.id) && due(p))
          await run(p.id, true).catch((e) => {
            if (!closing) onError(e.message);
          });
      }
    } finally {
      ticking = false;
    }
  }
  function start() {
    const go = () => tick().catch((e) => onError(readable(e)));
    timers = [setTimeout(go, 3000), setInterval(go, MINUTE)];
    timers.forEach((t) => t.unref());
  }
  // No new work. A finished snapshot may still be archived.
  function finish() {
    timers.forEach((t) => clearTimeout(t));
    timers = [];
  }
  // The process is about to exit, so tidy up at once.
  function close() {
    closing = true;
    finish();
    for (const f of [current.partial, current.stage])
      try {
        if (f) fs.rmSync(f, { recursive: true, force: true });
      } catch {}
  }
  load();
  return {
    get,
    set,
    setDir,
    adopt,
    now: (id = host()?.id) => run(id),
    tick,
    start,
    finish,
    close,
    clean,
    hold,
    idle: () => queue,
  };
}
module.exports = { backups, latest, fileName };

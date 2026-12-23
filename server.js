#!/usr/bin/env node
"use strict";
process.umask(0o077);
const fs = require("node:fs"),
  path = require("node:path");
const { rooms } = require("./app/room"),
  { internet } = require("./app/internet"),
  archive = require("./app/archive"),
  { backups, latest } = require("./app/backups");
const env = process.env,
  dir = path.resolve(env.SUGAR_DATA || "./data"),
  db = rooms(dir),
  relay = internet(path.join(dir, "internet-addresses"));
const [operation = "serve", filename] = process.argv.slice(2);
function secret(name) {
  const file = env["SUGAR_" + name + "_FILE"];
  return file ? fs.readFileSync(file, "utf8").replace(/\r?\n$/, "") : "";
}
// A whole number from the environment, or undefined when it is not set.
function number(name, low, high, text) {
  const raw = env["SUGAR_" + name];
  if (!raw) return;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < low || value > high)
    throw Error(text + " must be from " + low + " to " + high);
  return value;
}
let host,
  schedule,
  shutting = false;
function stop() {
  shutting = true;
  relay.stop();
  schedule?.finish();
  host?.close();
  if (host) schedule?.hold(() => host.exited);
  if (host)
    for (const name of ["internet.invite", "direct.invite"])
      fs.unlink(path.join(dir, name), () => {});
}
// Check the backup settings before opening the room.
async function backupPlan() {
  const hours = number("BACKUP_HOURS", 1, 720, "SUGAR_BACKUP_HOURS"),
    keep = number("BACKUP_KEEP", 1, 100, "SUGAR_BACKUP_KEEP") || 7;
  if (!env.SUGAR_BACKUP_DIR && !hours) return;
  if (!env.SUGAR_BACKUP_DIR || !hours)
    throw Error(
      "Automatic backups need both SUGAR_BACKUP_DIR and SUGAR_BACKUP_HOURS",
    );
  const pass = secret("BACKUP"),
    to = path.resolve(env.SUGAR_BACKUP_DIR);
  if (pass.length < 10)
    throw Error(
      "Automatic backups need SUGAR_BACKUP_FILE with at least 10 characters",
    );
  fs.mkdirSync(to, { recursive: true, mode: 0o700 });
  fs.accessSync(to, fs.constants.W_OK);
  return { dir: to, hours, keep, pass };
}
async function automaticBackups(plan) {
  schedule = backups({
    root: dir,
    list: db.list,
    host: () => (shutting ? null : host),
    // Another room may use the same data directory right now.
    staleAfter: 3600000,
    onError: (message) => console.error("Automatic backup failed:", message),
  });
  // The newest existing file tells when the last backup was made.
  const last = await latest(plan.dir, host.id);
  schedule.adopt(host.id, { ...plan, last });
  await schedule.clean(true);
  schedule.start();
}
async function run() {
  const list = db.list(),
    id = env.SUGAR_ID || list[0]?.id;
  if (operation === "list") {
    console.log(JSON.stringify(list));
    return;
  }
  if (operation === "restore") {
    console.log(
      "Restored",
      await archive.restore(dir, filename, secret("BACKUP")),
    );
    return;
  }
  if (list.length > 1 && !env.SUGAR_ID) throw Error("Choose SUGAR_ID first");
  if (operation === "backup") {
    await archive.save(dir, id, filename, secret("BACKUP"));
    console.log("Encrypted backup saved");
    return;
  }
  if (operation !== "serve")
    throw Error("Expected serve, list, backup or restore");
  const port = Number(env.SUGAR_PORT || 47820),
    seconds = Number(env.SUGAR_TTL || 0);
  if (
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    !Number.isInteger(seconds) ||
    seconds < 0 ||
    seconds > 604800
  )
    throw Error("Invalid port or invite lifetime");
  if (id && !list.some((r) => r.id === id)) throw Error("Unknown SUGAR_ID");
  const uses = number("INVITE_USES", 0, 1000, "SUGAR_INVITE_USES") || 0,
    owner = env.SUGAR_OWNER || undefined;
  if (owner && !/^[a-f0-9]{32}$/.test(owner))
    throw Error("SUGAR_OWNER must be a 32-character member ID");
  const plan = await backupPlan();
  const password = secret("PASSWORD"),
    passphrase = secret("HISTORY");
  if (id && password && !list.find((r) => r.id === id).protected)
    throw Error("Guest passwords must be set on creation");
  host = await db.host({
    id,
    owner,
    moderator: env.SUGAR_MODERATOR || undefined,
    title: env.SUGAR_TITLE || "Sugar",
    port,
    password,
    passphrase,
  });
  host.child.once("exit", () => {
    if (!shutting) {
      console.error("Room server stopped");
      process.exitCode = 1;
      stop();
    }
  });
  const write = (file, value) => {
    const dest = path.join(dir, file);
    fs.writeFileSync(dest + ".tmp", value + "\n", { mode: 0o600 });
    fs.renameSync(dest + ".tmp", dest);
  };
  const address = env.SUGAR_ADDRESS || "127.0.0.1";
  if (!/^[a-zA-Z0-9.-]+$/.test(address))
    throw Error("Use an IPv4 address or host name");
  function writeDirect() {
    write("direct.invite", host.invite(address));
  }
  async function issue() {
    if (seconds || uses) {
      // This kind ends with the process, so restarts never pile up invites.
      const link = await host.direct({
        address,
        seconds,
        uses,
        label: "direct.invite file",
        kind: "internet",
      });
      if (shutting) return;
      write("direct.invite", link);
    } else writeDirect();
    if (env.SUGAR_INTERNET === "1") {
      const url = await relay.share(host, uses ? { seconds, uses } : seconds);
      if (!shutting) write("internet.invite", url);
    }
  }
  // One at a time, so an older link never replaces a newer one.
  let issued = Promise.resolve();
  function refresh() {
    issued = issued
      .catch(() => {})
      .then(() => (shutting ? undefined : issue()));
    return issued;
  }
  const again = () =>
    refresh().catch(() => shutting || console.error("Invite refresh failed"));
  const remove = () => {
    for (const name of ["direct.invite", "internet.invite"])
      fs.rmSync(path.join(dir, name), { force: true });
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  process.on("SIGHUP", again);
  // The owner reset the links, so the saved ones no longer work.
  host.onLinks(() => {
    remove();
    again();
  });
  remove();
  await refresh();
  if (plan && !shutting) await automaticBackups(plan);
  console.log(
    "Sugar server ready. Read the private invite files in the data directory.",
  );
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
  stop();
});

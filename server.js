#!/usr/bin/env node
"use strict";
process.umask(0o077);
const fs = require("node:fs"),
  path = require("node:path");
const { rooms } = require("./app/room"),
  { internet } = require("./app/internet"),
  archive = require("./app/archive");
const env = process.env,
  dir = path.resolve(env.SUGAR_DATA || "./data"),
  db = rooms(dir),
  relay = internet();
const [operation = "serve", filename] = process.argv.slice(2);
function secret(name) {
  const file = env["SUGAR_" + name + "_FILE"];
  return file ? fs.readFileSync(file, "utf8").replace(/\r?\n$/, "") : "";
}
let host,
  shutting = false;
function stop() {
  shutting = true;
  relay.stop();
  host?.close();
  if (host)
    for (const name of ["internet.invite", "direct.invite"])
      fs.unlink(path.join(dir, name), () => {});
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
  const password = secret("PASSWORD"),
    passphrase = secret("HISTORY");
  if (id && password && !list.find((r) => r.id === id).protected)
    throw Error("Guest passwords must be set on creation");
  host = await db.host({
    id,
    moderator: env.SUGAR_MODERATOR,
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
    if (seconds) {
      const shared = await host.ticket(seconds);
      if (shutting) return;
      write("direct.invite", host.invite(address).slice(0, -64) + shared);
    } else writeDirect();
    if (env.SUGAR_INTERNET === "1") {
      const url = await relay.share(host, seconds);
      if (!shutting) write("internet.invite", url);
    }
  }
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  process.on("SIGHUP", () =>
    issue().catch(() => console.error("Invite refresh failed")),
  );
  for (const name of ["direct.invite", "internet.invite"])
    fs.rmSync(path.join(dir, name), { force: true });
  await issue();
  console.log(
    "Sugar server ready. Read the private invite files in the data directory.",
  );
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
  stop();
});

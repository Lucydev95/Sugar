"use strict";
const path = require("node:path"),
  { spawn } = require("node:child_process"),
  { createPrivateKey, createPublicKey } = require("node:crypto");
const prefix = "sugar://join/";
const page = "https://lucydev95.github.io/Sugar/#";
function unpack(raw) {
  if (typeof raw !== "string") return;
  const url = raw.trim();
  const token = url.startsWith(prefix)
    ? url.slice(prefix.length)
    : page && url.startsWith(page)
      ? url.slice(page.length)
      : "";
  if (!/^[A-Za-z0-9_-]{130}$/.test(token)) return;
  const data = Buffer.from(token, "base64url");
  if (data.length !== 97 || data[0] > 3 || data.toString("base64url") !== token)
    return;
  return {
    key: data.subarray(1, 33).toString("hex"),
    relay: data[0],
    pin: data.subarray(33, 65).toString("hex").toUpperCase(),
    secret: data.subarray(65).toString("hex"),
  };
}
function pack(peer, local) {
  const [, , , pin, secret] = local.split("/");
  if (
    !/^[a-f0-9]{64}$/.test(peer.key) ||
    ![0, 1, 2, 3].includes(peer.relay) ||
    !/^[A-F0-9]{64}$/.test(pin) ||
    !/^[a-f0-9]{64}$/.test(secret)
  )
    throw Error("Invalid invite details");
  const token = Buffer.concat([
    Buffer.from([peer.relay]),
    Buffer.from(peer.key + pin + secret, "hex"),
  ]).toString("base64url");
  return (page || prefix) + token;
}
function publicKey(secret) {
  const key = createPrivateKey({
    key: Buffer.from("302e020100300506032b657004220420" + secret, "hex"),
    format: "der",
    type: "pkcs8",
  });
  return createPublicKey(key)
    .export({ format: "der", type: "spki" })
    .subarray(-32)
    .toString("hex");
}
function deepLink(argv) {
  return argv.find(
    (v) => typeof v === "string" && v.startsWith(prefix) && unpack(v),
  );
}
function bridge(args, onExit, key) {
  const child = spawn(
    path.join(
      __dirname,
      process.platform === "win32" ? "sugar-link.exe" : "sugar-link",
    ),
    args,
    { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
  );
  child.stdin.on("error", () => {});
  if (key) child.stdin.write(key + "\n");
  const stop = () => {
    child.stdin.end();
    const watchdog = setTimeout(() => child.kill(), 2500);
    watchdog.unref();
    child.once("close", () => clearTimeout(watchdog));
  };
  const ready = new Promise((resolve, reject) => {
    const fail = () =>
      reject(
        Error(
          "Internet invite unavailable. Check your connection and ask the host for a current link.",
        ),
      );
    const timer = setTimeout(() => {
      fail();
      stop();
    }, 48000);
    child.once("error", fail);
    child.once("close", () => {
      clearTimeout(timer);
      fail();
      onExit();
    });
    require("node:readline")
      .createInterface({ input: child.stdout })
      .once("line", (line) => {
        clearTimeout(timer);
        try {
          resolve(JSON.parse(line));
        } catch {
          fail();
          stop();
        }
      });
  });
  return { ready, stop };
}
function internet() {
  let active;
  function stop() {
    const prev = active;
    active = null;
    prev?.stop();
  }
  function launch(args) {
    const job = bridge(args, () => {
      if (active === job) active = null;
    });
    active = job;
    return job;
  }
  return {
    stop,
    // A number of seconds, or {seconds, uses, label} for a tracked invite.
    // "fixed" is an address that outlives this host, see handover-main.js.
    async share(host, options = 0, fixed = null) {
      if (!host) throw Error("Start hosting first");
      const { seconds, uses, label } =
        typeof options === "object" && options ? options : { seconds: options };
      const local = host.invite("127.0.0.1");
      let peer = await fixed;
      const lasting = !!peer;
      if (!peer) {
        const job = active || launch(["host", new URL(local).port]);
        peer = await job.ready;
        if (active !== job) throw Error("Host closed");
      }
      return pack(
        peer,
        local.slice(0, local.lastIndexOf("/") + 1) +
          (seconds || typeof options === "object"
            ? await host.ticket({
                seconds,
                uses,
                label,
                kind: "internet",
                lasting,
              })
            : host.sessionToken),
      );
    },
    publicKey,
    // Keeps a fixed address online until stop(). Null in "online" means it gave up.
    keep(port, key, relay) {
      let over = false,
        job,
        timer,
        pause = 5000,
        settle;
      const online = new Promise((ok) => (settle = ok));
      const open = () => {
        const args = ["host", String(port), "fixed"];
        if (Number.isInteger(relay)) args.push(String(relay));
        job = bridge(
          args,
          () => {
            if (over) return;
            timer = setTimeout(open, pause);
            pause = Math.min(pause * 2, 120000);
          },
          key,
        );
        job.ready.then(
          (peer) => {
            pause = 5000;
            relay = peer.relay;
            settle(peer);
          },
          () => {},
        );
      };
      open();
      return {
        online,
        stop() {
          over = true;
          clearTimeout(timer);
          settle(null);
          job.stop();
        },
      };
    },
    // One connection to a host, if it is online. Null after the wait.
    async reach({ key, relay }, wait) {
      const job = bridge(["join", key, String(relay)], () => {});
      let timer;
      const found = await Promise.race([
        job.ready.catch(() => null),
        new Promise((ok) => (timer = setTimeout(ok, wait, null))),
      ]);
      clearTimeout(timer);
      if (Number.isInteger(found?.port))
        return { port: found.port, stop: job.stop };
      job.stop();
      return null;
    },
    async route(raw) {
      const peer = unpack(raw);
      if (!peer) {
        if (/^https?:|^sugar:\/\/join\//i.test(raw))
          throw Error("Incomplete internet invite. Copy the full link.");
        return raw;
      }
      const job = launch(["join", peer.key, String(peer.relay)]);
      const { port } = await job.ready;
      if (active !== job || !Number.isInteger(port) || port < 1 || port > 65535)
        throw Error("Disconnected");
      return "sugar://127.0.0.1:" + port + "/" + peer.pin + "/" + peer.secret;
    },
  };
}
module.exports = { deepLink, internet, pack, unpack, publicKey };

"use strict";
// Network probes for "Check my connection". They only run on request, never
// report addresses to anyone, and always end within LIMIT.
const crypto = require("node:crypto");
const LIMIT = 6000;
const targets = {
  web: { host: "github.com", port: 443 },
  // Two operators, so one outage or one odd router rule can't decide alone.
  stun: [
    { host: "stun.l.google.com", port: 19302 },
    { host: "stun.cloudflare.com", port: 3478 },
  ],
  // The relays in link/src/main.rs, from iroh 0.95.1 (iroh::defaults::prod).
  relays: ["use1-1", "usw1-1", "euc1-1", "aps1-1"].map((name) => ({
    host: name + ".relay.n0.iroh-canary.iroh.link",
    port: 443,
  })),
};
const COOKIE = 0x2112a442;
function stunRequest(id = crypto.randomBytes(12)) {
  const b = Buffer.alloc(20);
  b.writeUInt16BE(1);
  b.writeUInt32BE(COOKIE, 4);
  id.copy(b, 8);
  return b;
}
// The public address a server saw, as "address port". Null if it isn't an answer.
function stunAnswer(b, request) {
  if (
    b.length < 20 ||
    b.readUInt16BE() !== 0x101 ||
    b.readUInt16BE(2) + 20 > b.length ||
    !b.subarray(4, 20).equals(request.subarray(4, 20))
  )
    return null;
  const end = 20 + b.readUInt16BE(2);
  let plain = null;
  for (let i = 20; i + 4 <= end; ) {
    const type = b.readUInt16BE(i),
      n = b.readUInt16BE(i + 2),
      at = i + 4;
    if (at + n > end) break;
    if ((type === 0x20 || type === 1) && n >= 8) {
      const size = b[at + 1] === 2 ? 16 : 4;
      if (n >= 4 + size) {
        const xor = type === 0x20,
          port = b.readUInt16BE(at + 2) ^ (xor ? COOKIE >>> 16 : 0),
          raw = Buffer.from(b.subarray(at + 4, at + 4 + size));
        if (xor) for (let j = 0; j < size; j++) raw[j] ^= b[4 + j];
        const address =
          size === 4
            ? raw.join(".")
            : raw.toString("hex").match(/.{4}/g).join(":");
        const seen = { address, port };
        if (xor) return seen;
        plain = seen;
      }
    }
    i = at + Math.ceil(n / 4) * 4;
  }
  return plain;
}
// One word for why a connection attempt failed.
function failure(e) {
  const code = e?.code || "";
  if (["ENOTFOUND", "EAI_AGAIN", "EAI_NODATA", "EAI_FAIL"].includes(code))
    return "name";
  if (code === "ECONNREFUSED") return "refused";
  if (
    ["EHOSTUNREACH", "ENETUNREACH", "ENETDOWN", "EADDRNOTAVAIL"].includes(code)
  )
    return "unreachable";
  if (["EPERM", "EACCES"].includes(code)) return "denied";
  if (code === "ETIMEDOUT") return "timeout";
  if (/CERT|SIGNATURE|ISSUER|ALTNAME|SELF_SIGNED/.test(code))
    return "certificate";
  return "failed";
}
function probes({
  dns = require("node:dns"),
  net = require("node:net"),
  tls = require("node:tls"),
  dgram = require("node:dgram"),
  interfaces = require("node:os").networkInterfaces,
  to = targets,
  limit = LIMIT,
  now = () => performance.now(),
} = {}) {
  const outside = () =>
    Object.values(interfaces())
      .flat()
      .filter((i) => i && !i.internal);
  const v4 = () =>
    outside()
      .filter((i) => i.family === "IPv4")
      .map((i) => i.address);
  // Global unicast only. Every computer has a link-local address.
  const v6 = () =>
    outside().some((i) => i.family === "IPv6" && /^[23]/.test(i.address));
  function lookup(host, family, signal) {
    return new Promise((resolve, reject) => {
      const stop = () => reject({ code: "ETIMEDOUT" });
      // The system's own lookup can't be cancelled, so stop waiting instead.
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", stop);
        reject({ code: "EAI_AGAIN" });
      }, limit - 500);
      signal.addEventListener("abort", stop, { once: true });
      dns.lookup(host, { family }, (e, address) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        e ? reject(e) : resolve(address);
      });
    });
  }
  function open({ host, port }, secure, signal, within = limit) {
    return new Promise((resolve) => {
      const start = now();
      if (signal.aborted) return resolve({ ok: false, why: "timeout" });
      const s = secure
        ? tls.connect({ host, port, servername: host })
        : net.connect({ host, port });
      const end = (result) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        s.destroy();
        resolve(result);
      };
      const stop = () => end({ ok: false, why: "timeout" });
      const timer = setTimeout(stop, within);
      signal.addEventListener("abort", stop, { once: true });
      s.once(secure ? "secureConnect" : "connect", () =>
        end({ ok: true, ms: Math.round(now() - start) }),
      );
      s.on("error", (e) => end({ ok: false, why: failure(e) }));
      s.once("close", () => end({ ok: false, why: "failed" }));
    });
  }
  // Asks every server from one socket, so the answers can be compared.
  async function stun(family, signal) {
    const servers = await Promise.all(
      to.stun.map(async ({ host, port }) => {
        try {
          const address = await lookup(host, family, signal);
          return { address, port, request: stunRequest() };
        } catch {
          return { why: "name" };
        }
      }),
    );
    const known = servers.filter((s) => s.address);
    if (!known.length || signal.aborted) return servers;
    const socket = dgram.createSocket(family === 6 ? "udp6" : "udp4");
    await new Promise((resolve) => {
      const timers = [],
        start = now();
      let ended = false;
      const end = () => {
        if (ended) return;
        ended = true;
        timers.forEach(clearTimeout);
        signal.removeEventListener("abort", end);
        try {
          socket.close();
        } catch {}
        resolve();
      };
      signal.addEventListener("abort", end, { once: true });
      socket.on("error", (e) => {
        for (const s of known) if (!s.seen) s.why = failure(e);
        end();
      });
      socket.on("message", (b) => {
        for (const s of known) {
          const seen = !s.seen && stunAnswer(b, s.request);
          if (!seen) continue;
          Object.assign(s, { seen, ms: Math.round(now() - start) });
          delete s.why;
        }
        if (known.every((s) => s.seen)) end();
      });
      socket.bind(0, () => {
        if (ended) return;
        const ask = () => {
          for (const s of known)
            if (!s.seen)
              socket.send(s.request, s.port, s.address, (e) => {
                if (e && !s.seen) s.why = failure(e);
              });
        };
        ask();
        // UDP may simply lose a packet. Ask again before calling it blocked.
        for (const part of [0.1, 0.25, 0.45, 0.6])
          timers.push(setTimeout(ask, limit * part));
        timers.push(setTimeout(end, limit * 0.8));
      });
    });
    return servers;
  }
  const steps = {
    async internet(signal) {
      const adapters = outside().length > 0;
      if (!adapters) return { adapters, ok: false, why: "unreachable" };
      try {
        const host = await lookup(to.web.host, 0, signal);
        return {
          adapters,
          ...(await open({ ...to.web, host }, false, signal)),
        };
      } catch (e) {
        return { adapters, ok: false, why: failure(e) };
      }
    },
    async udp(signal) {
      const servers = await stun(4, signal),
        seen = servers.flatMap((s) => (s.seen ? [s.seen] : []));
      return {
        answered: seen.length,
        silent: servers.filter((s) => s.address && !s.seen).length,
        denied: servers.some((s) => s.why === "denied"),
        ms: Math.min(...servers.map((s) => s.ms ?? Infinity)) || 0,
        // Only the comparison leaves this function, never the address.
        nat:
          seen.length < 2
            ? null
            : v4().includes(seen[0].address)
              ? "open"
              : seen.every(
                    (s) =>
                      s.port === seen[0].port && s.address === seen[0].address,
                  )
                ? "easy"
                : "strict",
      };
    },
    async ipv6(signal) {
      if (!v6()) return { has: false, ok: false };
      return { has: true, ok: (await stun(6, signal)).some((s) => s.seen) };
    },
    async relay(signal) {
      const all = await Promise.all(
        to.relays.map((r) => open(r, true, signal)),
      );
      return {
        total: all.length,
        reached: all.filter((r) => r.ok).length,
        ms: Math.min(...all.map((r) => r.ms ?? Infinity)) || 0,
        why: all.map((r) => r.why || ""),
      };
    },
    async hosting(signal, port) {
      if (!port) return null;
      const addresses = [...new Set(v4())].slice(0, 12);
      const [local, ...lan] = await Promise.all(
        ["127.0.0.1", ...addresses].map((host) =>
          open({ host, port }, false, signal, limit / 2),
        ),
      );
      return {
        port,
        listening: local.ok,
        lan: addresses.map((address, i) => ({ address, ok: lan[i].ok })),
      };
    },
  };
  return { steps, stun };
}
function install(handle, { port, make = probes }) {
  const { steps } = make();
  let run = new AbortController();
  handle("netCheckStop", () => run.abort());
  handle("netCheck", async (step) => {
    if (step === "begin") {
      run.abort();
      run = new AbortController();
      return true;
    }
    if (typeof step !== "string" || !Object.hasOwn(steps, step))
      throw Error("Unknown check");
    const facts = await steps[step](
      run.signal,
      step === "hosting" ? port() : undefined,
    );
    // Infinity does not survive as a useful number.
    if (facts && !Number.isFinite(facts.ms)) delete facts.ms;
    return facts;
  });
}
module.exports = { probes, targets, stunRequest, stunAnswer, failure, install };

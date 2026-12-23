const tls = require("node:tls"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { X509Certificate } = require("node:crypto");
const clean = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const pin = (cert) =>
  new X509Certificate(cert).fingerprint256.replaceAll(":", "");
// Half an emoji, left by cutting a text, would end the connection.
const whole = (_, v) => (typeof v === "string" ? v.toWellFormed() : v);
function wire(s, receive, max = 100000) {
  let buffer = "";
  s.setEncoding("utf8");
  s.on("data", (d) => {
    // Search only new data. Rescanning a large partial message blocks the app.
    let from = buffer.length,
      i;
    buffer += d;
    while ((i = buffer.indexOf("\n", from)) >= 0) {
      const line = buffer.slice(0, i);
      buffer = buffer.slice(i + 1);
      from = 0;
      try {
        if (i > max) throw Error();
        receive(JSON.parse(line));
      } catch {
        s.destroy();
        return;
      }
    }
    if (buffer.length > max) s.destroy();
  });
  s.on("error", () => s.destroy());
  return (m) => {
    if (m.type === "media" && s.writableLength > 131072) return;
    if (s.writableLength > 24000000) s.destroy();
    else s.write(JSON.stringify(m, m.type === "media" ? null : whole) + "\n");
  };
}
function rooms(root) {
  root = path.resolve(root);
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const list = (onUnreadable) =>
    fs
      .readdirSync(root)
      .filter((x) => x.endsWith(".json"))
      .flatMap((x) => {
        try {
          const { id, title, port, vault, auth } = JSON.parse(
            fs.readFileSync(path.join(root, x)),
          );
          if (typeof id !== "string" || typeof title !== "string")
            throw Error("Invalid room");
          return [{ id, title, port, encrypted: !!vault, protected: !!auth }];
        } catch {
          onUnreadable?.();
          return [];
        }
      });
  // The server names new rooms itself, so find the one with this secret.
  const created = (secret) =>
    list().find(({ id }) => {
      try {
        const file = path.join(root, id + ".json");
        return JSON.parse(fs.readFileSync(file)).secret === secret;
      } catch {}
    })?.id;
  function host(options) {
    return new Promise((resolve, reject) => {
      const child = require("node:child_process").spawn(
        path.join(
          __dirname,
          process.platform === "win32" ? "rally-core.exe" : "rally-core",
        ),
        [],
        { cwd: root, windowsHide: true },
      );
      const close = () => child.kill();
      let error = "";
      child.on("error", reject);
      child.stdin.on("error", (e) => {
        if (e.code !== "EPIPE") reject(e);
      });
      child.stderr.on("data", (d) => (error += d));
      child.on("exit", () => reject(Error(error || "Server exited")));
      // The server answers every command with one line, in order.
      const replies = [],
        listeners = [],
        events = [];
      let ready, secret;
      const exited = new Promise((ok) =>
        child.on("exit", () => {
          replies.splice(0).forEach((r) => r.reject(Error("Server stopped")));
          ok();
        }),
      );
      function request(command) {
        return new Promise((resolve, reject) => {
          if (
            !child.stdin.writable ||
            child.exitCode !== null ||
            child.signalCode !== null
          )
            throw Error("Server stopped");
          replies.push({ resolve, reject });
          child.stdin.write(JSON.stringify(command) + "\n");
        });
      }
      // A number is a lifetime in seconds. Zero in the object form never expires.
      async function ticket(options) {
        const {
          seconds = 0,
          uses = 0,
          label = "",
          kind = "direct",
          lasting = false,
        } = typeof options === "number" ? { seconds: options } : options || {};
        if (
          !Number.isInteger(seconds) ||
          seconds < (typeof options === "object" ? 0 : 1) ||
          seconds > 604800
        )
          throw Error("Invalid invite lifetime");
        if (!Number.isInteger(uses) || uses < 0 || uses > 1000)
          throw Error("Invalid number of invite uses");
        if (typeof label !== "string" || [...label].length > 40)
          throw Error("Use at most 40 characters for the invite label");
        if (kind !== "direct" && kind !== "internet")
          throw Error("Invalid invite kind");
        const { ticket } = await request({
          type: "ticket",
          seconds,
          uses,
          label,
          kind,
          lasting,
        });
        if (!/^[a-f0-9]{64}$/.test(ticket)) throw Error("Invalid invite");
        return ticket;
      }
      // A private copy of the running room. The caller removes the folder.
      async function snapshot() {
        const { snapshot } = await request({ type: "snapshot" });
        if (!/^\.snap-[a-f0-9-]{36}$/.test(snapshot))
          throw Error("Invalid snapshot");
        return path.join(root, snapshot);
      }
      child.stdin.write(JSON.stringify(options) + "\n");
      require("node:readline")
        .createInterface({ input: child.stdout })
        .on("line", (line) => {
          let message;
          try {
            message = JSON.parse(line);
          } catch {
            message = { error: "Unexpected server response" };
          }
          if (ready && message.event) {
            if (message.event === "links") {
              secret = message.secret;
              ready.sessionToken = message.sessionToken;
              listeners.forEach((fn) => fn());
            } else events.forEach((fn) => fn(message));
            return;
          }
          if (ready) {
            const reply = replies.shift();
            if (message.error) reply?.reject(Error(message.error));
            else reply?.resolve(message);
            return;
          }
          if (message.error) {
            reject(Error(message.error));
            close();
            return;
          }
          const { owner, port, pin, sessionToken, link } = message;
          secret = message.secret;
          const addresses = Object.values(os.networkInterfaces())
            .flat()
            .filter((i) => !i.internal && i.family === "IPv4")
            .map((i) => i.address);
          const invite = (address) =>
            "sugar://" + address + ":" + port + "/" + pin + "/" + secret;
          // A direct link with its own lifetime, use limit and label.
          const direct = async ({ address, ...terms } = {}) => {
            if (typeof address !== "string" || !/^[\w.-]{1,253}$/.test(address))
              throw Error("Use an IPv4 address or host name");
            const token = await ticket(terms);
            return invite(address).slice(0, -64) + token;
          };
          ready = {
            id: options.id || created(secret),
            port,
            close,
            owner,
            addresses,
            invite,
            direct,
            sessionToken,
            link,
            ticket,
            snapshot,
            onLinks: (fn) => listeners.push(fn),
            onEvent: (fn) => events.push(fn),
            request,
            exited,
            child,
          };
          resolve(ready);
        });
    });
  }
  return { host, list };
}
// Which kind of failure ended a connection. The person sees advice for it.
function lostReason({ stage, code, slow }) {
  if (stage === "joined") return "lost";
  if (stage === "secure") return slow ? "silent" : "refusedInvite";
  if (stage === "mismatch") return "certificate";
  if (["ENOTFOUND", "EAI_AGAIN", "EAI_NODATA", "EAI_FAIL"].includes(code))
    return "address";
  if (code === "ECONNREFUSED") return "refused";
  if (["EHOSTUNREACH", "ENETUNREACH", "ENETDOWN"].includes(code))
    return "unreachable";
  if (slow || code === "ETIMEDOUT") return "timeout";
  if (/SSL|TLS|EPROTO/.test(code)) return "notSugar";
  return "dropped";
}
function connect(
  invite,
  name,
  receive,
  closed,
  owner,
  identity,
  password,
  presence = "online",
  latency,
) {
  const match =
    /^(?:sugar|rally):\/\/([\w.-]+):(\d{1,5})\/([A-F0-9]{64})\/([a-f0-9]{64})$/.exec(
      invite.trim(),
    );
  if (!match || !clean(name, 32)) throw Error("Check your invite and name");
  const [, host, port, fingerprint, secret] = match;
  const end = { stage: "", code: "", slow: false };
  const s = tls.connect(
    { host, port: Number(port), rejectUnauthorized: false },
    () => {
      if (pin(s.getPeerCertificate().raw) !== fingerprint) {
        end.stage = "mismatch";
        return s.destroy();
      }
      end.stage = "secure";
      send({
        secret,
        name,
        owner,
        identity,
        password,
        gaming: true,
        slim: true,
        presence,
        delta: true,
        handover: true,
      });
    },
  );
  // TCP alone can take many minutes to notice that the host is gone.
  let silent = 0,
    beat,
    answers = false;
  // Times of pings without an answer. The host answers them in order.
  const asked = [];
  s.on("error", (e) => (end.code ||= e.code || ""));
  function ping() {
    // One late answer says enough. Don't queue more behind it.
    if (asked.length) {
      const waited = performance.now() - asked[0];
      if (waited > 4000) latency?.(waited);
      return;
    }
    if (!answers || s.destroyed) return;
    asked.push(performance.now());
    send({ type: "ping" });
  }
  s.on("data", () => (silent = 0));
  const send = wire(
    s,
    (m) => {
      if (m.type === "pong") {
        const from = asked.shift();
        if (from !== undefined) latency?.(performance.now() - from);
        return;
      }
      if (m.type === "welcome") {
        s.setTimeout(0);
        end.stage = "joined";
        answers = m.ping === true;
        clearInterval(beat);
        // Older hosts do not answer.
        if (m.ping === true)
          beat = setInterval(() => {
            if (++silent > 3) return s.destroy();
            asked.push(performance.now());
            send({ type: "ping" });
          }, 15000);
      }
      receive(m);
    },
    24000000,
  );
  s.setTimeout(12000, () => {
    end.slow = true;
    s.destroy();
  });
  s.setKeepAlive(true, 15000);
  s.on("close", () => {
    clearInterval(beat);
    closed(lostReason(end));
  });
  return { send, ping, close: () => s.destroy() };
}
module.exports = { rooms, connect, lostReason };

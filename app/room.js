const tls = require("node:tls"),
  fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { X509Certificate } = require("node:crypto");
const clean = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const pin = (cert) =>
  new X509Certificate(cert).fingerprint256.replaceAll(":", "");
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
    else s.write(JSON.stringify(m) + "\n");
  };
}
function rooms(root) {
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
      const tickets = [];
      child.on("exit", () =>
        tickets.splice(0).forEach((t) => t.reject(Error("Server stopped"))),
      );
      function ticket(seconds) {
        if (
          !Number.isInteger(seconds) ||
          seconds < 1 ||
          seconds > 604800 ||
          !child.stdin.writable
        )
          return Promise.reject(Error("Invalid invite lifetime"));
        return new Promise((resolve, reject) => {
          tickets.push({ resolve, reject });
          child.stdin.write(JSON.stringify({ type: "ticket", seconds }) + "\n");
        });
      }
      child.stdin.write(JSON.stringify(options) + "\n");
      require("node:readline")
        .createInterface({ input: child.stdout })
        .on("line", (line) => {
          if (tickets.length) {
            tickets.shift().resolve(JSON.parse(line).ticket);
            return;
          }
          const { owner, port, pin, secret, sessionToken } = JSON.parse(line);
          const addresses = Object.values(os.networkInterfaces())
            .flat()
            .filter((i) => !i.internal && i.family === "IPv4")
            .map((i) => i.address);
          const invite = (address) =>
            "sugar://" + address + ":" + port + "/" + pin + "/" + secret;
          resolve({
            close,
            owner,
            addresses,
            invite,
            sessionToken,
            ticket,
            child,
          });
        });
    });
  }
  return { host, list };
}
function connect(invite, name, receive, closed, owner, identity, password) {
  const match =
    /^(?:sugar|rally):\/\/([\w.-]+):(\d{1,5})\/([A-F0-9]{64})\/([a-f0-9]{64})$/.exec(
      invite.trim(),
    );
  if (!match || !clean(name, 32)) throw Error("Check your invite and name");
  const [, host, port, fingerprint, secret] = match;
  const s = tls.connect(
    { host, port: Number(port), rejectUnauthorized: false },
    () => {
      if (pin(s.getPeerCertificate().raw) !== fingerprint) return s.destroy();
      send({ secret, name, owner, identity, password, gaming: true });
    },
  );
  const send = wire(
    s,
    (m) => {
      if (m.type === "welcome") s.setTimeout(0);
      receive(m);
    },
    24000000,
  );
  s.setTimeout(12000, () => s.destroy());
  s.setKeepAlive(true, 15000);
  s.on("close", closed);
  return { send, close: () => s.destroy() };
}
module.exports = { rooms, connect };

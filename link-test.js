const assert = require("node:assert/strict"),
  net = require("node:net"),
  { spawn } = require("node:child_process"),
  { once } = require("node:events");
const children = [];
async function launch(...args) {
  const child = spawn(process.argv[2], args.map(String), {
    stdio: ["pipe", "pipe", "inherit"],
  });
  children.push(child);
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", () => reject(Error("Link exited")));
    require("node:readline")
      .createInterface({ input: child.stdout })
      .once("line", (s) => resolve(JSON.parse(s)));
  });
}
(async () => {
  const limit = setTimeout(() => process.exit(2), 100000);
  const echo = net.createServer((s) => s.pipe(s));
  try {
    echo.listen(0, "127.0.0.1");
    await once(echo, "listening");
    const { key, relay } = await launch("host", echo.address().port);
    assert.match(key, /^[a-f0-9]{64}$/);
    assert([0, 1, 2, 3].includes(relay));
    console.log("Public relay ready", relay);
    const { port } = await launch("join", key, relay);
    const socket = net.connect(port, "127.0.0.1");
    await once(socket, "connect");
    const payload = require("node:crypto").randomBytes(65536);
    socket.write(payload);
    let got = Buffer.alloc(0);
    for await (const b of socket) {
      got = Buffer.concat([got, b]);
      if (got.length >= payload.length) break;
    }
    assert.deepEqual(got, payload);
    console.log("Relay-only addressing and 64 KiB round trip passed");
  } finally {
    children.forEach((c) => c.kill());
    echo.close();
    clearTimeout(limit);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

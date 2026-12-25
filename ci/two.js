// Temporary: sugar-link between two GitHub runners (two public addresses).
// node two.js host|join <seconds> <hostname>=<binary> ...
const { spawn } = require("child_process"), net = require("net"), crypto = require("crypto");
const { publicKey } = require("../app/internet");
const [role, secs, ...rest] = process.argv.slice(2);
const end = Date.now() + secs * 1000, run = process.env.GITHUB_RUN_ID + "/" + process.env.GITHUB_RUN_ATTEMPT;
const secret = (v, r) => crypto.createHash("sha256").update([run, process.env.PAIR, v, r].join()).digest("hex");
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function start(bin, args, key) {
  const c = spawn(bin, args.map(String), { stdio: ["pipe", "pipe", "pipe"] });
  let err = ""; c.stderr.on("data", (d) => (err += d)); c.stdin.on("error", () => {});
  if (key) c.stdin.write(key + "\n");
  const line = new Promise((ok, no) => {
    require("readline").createInterface({ input: c.stdout }).once("line", (l) => ok(JSON.parse(l)));
    c.once("close", (code) => no(Error("exit " + code + " " + err.trim()))); c.once("error", no);
  });
  line.catch(() => {});
  return { c, line };
}
async function once(port) {
  const s = net.connect(port, "127.0.0.1"), data = crypto.randomBytes(1 << 20);
  const t = Date.now(); s.write(data); let got = 0; const h = crypto.createHash("sha256");
  s.setTimeout(40000, () => s.destroy(Error("stalled at " + got)));
  for await (const b of s) { h.update(b); got += b.length; if (got >= data.length) break; }
  if (h.digest("hex") !== crypto.createHash("sha256").update(data).digest("hex")) throw Error("bad data " + got);
  return Date.now() - t;
}
(async () => {
  const jobs = [];
  if (role === "host") {
    const echo = net.createServer((s) => { s.on("error", () => {}); s.pipe(s); }).listen(0, "127.0.0.1");
    await new Promise((r) => echo.once("listening", r));
    for (const x of rest) for (const r of [0, 1, 2, 3]) jobs.push((async () => {
      const [v, bin] = x.split("=");
      while (Date.now() < end) {
        const j = start(bin, ["host", echo.address().port, "fixed", r], secret(v, r));
        try { await j.line; log("HOST", v, "relay", r, "online"); await new Promise((ok) => { j.c.once("close", ok); setTimeout(ok, Math.max(0, end - Date.now())); }); j.c.kill(); }
        catch (e) { log("HOST", v, "relay", r, "FAILED:", e.message); await sleep(15000); }
      }
    })());
    await Promise.all(jobs); process.exit(0);
  }
  let bad = 0; await sleep(20000);
  // Pairs: every joiner binary with every host version.
  const hosts = process.env.HOSTS.split(" ");
  for (const x of rest) for (const hv of hosts) for (const r of [0, 1, 2, 3]) jobs.push((async () => {
    const [v, bin] = x.split("="); let last;
    while (Date.now() < end) {
      const t = Date.now(), j = start(bin, ["join", publicKey(secret(hv, r)), r]);
      try { const { port } = await j.line; const c = Date.now() - t; const ms = await once(port); j.c.kill();
        log("PASS", v, "joins", hv, "relay", r, "connect", c, "ms, 1 MiB echo", ms, "ms"); return; }
      catch (e) { last = e.message; j.c.kill(); await sleep(8000); }
    }
    bad++; log("FAIL", v, "joins", hv, "relay", r, last);
  })());
  await Promise.all(jobs); process.exit(bad ? 1 : 0);
})();

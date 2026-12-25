const { spawn } = require("child_process"), fs = require("fs");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function game(hz) {
  const dir = "/tmp/game" + hz; fs.mkdirSync(dir);
  fs.writeFileSync(dir + "/package.json", '{"main":"main.js"}');
  fs.writeFileSync(dir + "/main.js", `const { app, BrowserWindow } = require("electron");
app.setPath("userData", __dirname + "/profile");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 400, height: 300 });
  await w.loadURL("data:text/html,<title>Game ${hz}</title>");
  await w.webContents.executeJavaScript("const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); g.gain.value = .3; o.frequency.value = ${hz}; o.connect(g).connect(c.destination); o.start(); 0");
  console.log("window " + w.getMediaSourceId().split(":")[1]);
});`);
  const c = spawn(process.env.E, [dir]);
  c.window = await new Promise((r) => c.stdout.on("data", (d) => { const m = /window (\d+)/.exec(d); if (m) r(m[1]); }));
  return c;
}
function mag(b, hz) { const n = b.length / 4; let x = 0, y = 0; for (let i = 0; i < n; i++) { const a = b.readInt16LE(i * 4), p = 2 * Math.PI * hz * i / 48000; x += a * Math.cos(p); y += a * Math.sin(p); } return Math.round(Math.hypot(x, y) / n); }
async function listen(v, w, ms = 7000) {
  const h = spawn("/tmp/sugar-audio-" + v, [w]); const got = []; let err = "";
  h.stdout.on("data", (d) => got.push(d)); h.stderr.on("data", (d) => (err += d));
  await wait(ms); h.kill(); const b = Buffer.concat(got), line = [];
  for (let i = 0; i + 96000 <= b.length; i += 96000) line.push(mag(b.subarray(i, i + 96000), 440) + "/" + mag(b.subarray(i, i + 96000), 880));
  console.log(v, "window", w, b.length, line.join(" "), err.trim().replace(/\n/g, " | "));
}
(async () => {
  const games = [await game(440)];
  if (process.argv[2] === "two") games.push(await game(880));
  for (const round of [1, 2]) for (const v of ["b", "ab", "bd"]) for (const g of games) await listen(v, g.window);
  games.forEach((g) => g.kill());
  process.exit();
})();

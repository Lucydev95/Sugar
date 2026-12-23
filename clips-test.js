// Records real WebM in Electron, then trims it in node and checks it with ffprobe.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path"),
  vm = require("node:vm");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-clips-"));
const source = fs.readFileSync("app/clips.js", "utf8"),
  ctx = vm.createContext({ TextEncoder, tr: require("./app/lang") });
// Only the part above the user interface, to prove it needs no DOM.
vm.runInContext(source.slice(0, source.indexOf("const clipChoices")), ctx);
const probe = (file, args) =>
  execFileSync("ffprobe", ["-v", "error", ...args.split(" "), file])
    .toString()
    .replaceAll("\r", "")
    .trim();
async function record(page, seconds, audio) {
  const text = await page.evaluate(
    async ({ seconds, audio }) => {
      const canvas = document.createElement("canvas"),
        g = canvas.getContext("2d", { alpha: false });
      canvas.width = 640;
      canvas.height = 360;
      let n = 0;
      const paint = setInterval(() => {
        g.fillStyle = `hsl(${n * 3},60%,40%)`;
        g.fillRect(0, 0, 640, 360);
        g.fillStyle = "white";
        g.fillRect((n * 7) % 640, (n * 3) % 360, 60, 40);
        n++;
      }, 33);
      const stream = canvas.captureStream(30),
        ac = new AudioContext();
      if (audio) {
        const tone = ac.createOscillator(),
          out = ac.createMediaStreamDestination();
        tone.connect(out);
        tone.start();
        await ac.resume();
        stream.addTrack(out.stream.getAudioTracks()[0]);
      }
      const rec = new MediaRecorder(stream, {
          mimeType: "video/webm;codecs=vp8,opus",
          videoKeyFrameIntervalDuration: 2000,
        }),
        chunks = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.start(1000);
      await new Promise((r) => setTimeout(r, seconds * 1000));
      await new Promise((r) => {
        rec.onstop = r;
        rec.stop();
      });
      clearInterval(paint);
      ac.close();
      const url = await new Promise((r) => {
        const f = new FileReader();
        f.onload = () => r(f.result);
        f.readAsDataURL(new Blob(chunks));
      });
      return url.split(",")[1];
    },
    { seconds, audio },
  );
  return Buffer.from(text, "base64");
}
function trim(raw, seconds, step, cap) {
  const ring = ctx.clipRing(seconds, cap);
  let peak = 0;
  for (let i = 0; i < raw.length; i += step) {
    ring.push(new Uint8Array(raw.subarray(i, i + step)));
    peak = Math.max(peak, ring.size);
  }
  const cut = ring.cut();
  return { ...cut, peak, bytes: cut && Buffer.concat(cut.parts) };
}
function check(bytes, seconds, streams) {
  const file = path.join(dir, "cut.webm");
  fs.writeFileSync(file, bytes);
  const [start, length] = probe(
    file,
    "-show_entries format=start_time,duration -of csv=p=0",
  )
    .split(",")
    .map(Number);
  assert(start >= 0 && start < 0.2, "Starts at " + start);
  assert(length >= seconds - 0.3 && length < seconds + 3, "Lasts " + length);
  assert.equal(
    probe(file, "-show_entries stream=codec_name -of csv=p=0")
      .split("\n")
      .sort()
      .join("\n"),
    streams,
  );
  const flags = probe(
    file,
    "-select_streams v -show_entries packet=flags -of csv=p=0",
  ).split("\n");
  assert(flags[0].startsWith("K"), "Starts with a keyframe");
  assert.equal(
    execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "null", "-"], {
      stdio: ["ignore", "pipe", "pipe"],
    }).toString(),
    "",
  );
  return { length, frames: flags.length };
}
let app;
(async () => {
  app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + path.join(dir, "profile"),
    ],
    timeout: 30000,
  });
  const page = await app.firstWindow();
  const [both, silent] = await Promise.all([
    record(page, 14, true),
    record(page, 9, false),
  ]);
  assert(both.includes(Buffer.from("1f43b67501ffffffffffffff", "hex")));
  // Chunk borders never matter, down to splits inside IDs and sizes.
  const cuts = [262144, 5000, 7].map((step) => trim(both, 6, step));
  for (const cut of cuts) assert.deepEqual(cut.bytes, cuts[0].bytes);
  const { length, frames } = check(cuts[0].bytes, 6, "opus\nvp8");
  assert(Math.abs(cuts[0].seconds - length) < 0.2);
  assert(cuts[1].peak < both.length * 0.75);
  console.log("Trimmed 14 s to", length, "s,", frames, "frames");
  check(trim(silent, 4, 40000).bytes, 4, "vp8");
  // A buffer shorter than the chosen length is kept whole.
  check(trim(silent, 60, 40000).bytes, 9, "vp8");
  // Trimming a trimmed file covers clusters of known size.
  check(trim(cuts[0].bytes, 2, 3000).bytes, 2, "opus\nvp8");
  const cap = 200000,
    small = trim(both, 60, 4000, cap);
  assert(small.peak < cap + 60000 && small.bytes.length < cap + 10000);
  check(small.bytes, small.seconds, "opus\nvp8");
  // The duration and the cues let a player seek.
  fs.writeFileSync(path.join(dir, "seek.webm"), cuts[0].bytes);
  const seek = await page.evaluate(async (text) => {
    const v = document.createElement("video");
    v.src = URL.createObjectURL(
      new Blob([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))]),
    );
    await new Promise((r) => (v.onloadeddata = r));
    v.currentTime = 4;
    await new Promise((r) => (v.onseeked = r));
    return [v.duration, v.currentTime];
  }, cuts[0].bytes.toString("base64"));
  assert(Math.abs(seek[0] - length) < 0.2 && seek[1] === 4);
  const empty = ctx.clipRing(5);
  assert.equal(empty.cut(), null);
  empty.push(new Uint8Array(both.subarray(0, 300)));
  assert.equal(empty.cut(), null);
  for (const hex of [
    "00000000",
    "a3ff",
    "a38581000080ff",
    "1654ae6b84d7888888",
  ])
    assert.throws(
      () => ctx.clipRing(5).push(new Uint8Array(Buffer.from(hex, "hex"))),
      /Invalid WebM/,
    );
  console.log(
    "Clip length, keyframe start, chunk splits, memory cap, seeking and damaged input passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await app?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

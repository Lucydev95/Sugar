const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const children = [];
  const handlers = {},
    packets = [];
  const w = {
    on() {},
    isDestroyed: () => false,
    webContents: {
      on() {},
      send: (k, b) => {
        if (k === "pcm" && b) packets.push(b);
      },
    },
  };
  const service = require("./app/gaming-main").install(
    (k, v) => (handlers[k] = v),
    w,
    {},
  );
  try {
    for (const hz of [440, 880]) {
      const child = spawn("pacat", [
        "--playback",
        "--raw",
        "--channels=2",
        "--rate=48000",
        "--device=phones",
        "--client-name=Game" + hz,
        "--latency-msec=50",
      ]);
      children.push(child);
      child.stdin.on("error", () => {});
      const buf = Buffer.alloc(48000 * 4 * 12);
      for (let i = 0; i < buf.length; i += 4)
        for (let j of [0, 2])
          buf.writeInt16LE(
            Math.floor(7000 * Math.sin(((i / 4) * 2 * Math.PI * hz) / 48000)),
            i + j,
          );
      child.stdin.end(buf);
    }
    await wait(800);
    const apps = await handlers.audioApps();
    console.log(apps);
    assert.throws(() => handlers.appSound("unknown"));
    const item = apps.find((x) => x.name.includes("Game440"));
    assert(item);
    handlers.appSound(item.id);
    await wait(2500);
    handlers.appSound(null);
    const b = Buffer.concat(packets);
    assert(b.length >= 48000 * 4, b.length + " bytes");
    function magnitude(f) {
      let x = 0,
        y = 0;
      for (let i = 0; i < 48000; i++) {
        const a = b.readInt16LE(b.length - 192000 + i * 4),
          phi = (2 * Math.PI * f * i) / 48000;
        x += a * Math.cos(phi);
        y += a * Math.sin(phi);
      }
      return Math.hypot(x, y) / 48000;
    }
    console.log(
      "Selected 440 Hz, excluded 880 Hz",
      magnitude(440),
      magnitude(880),
    );
    assert(magnitude(440) > 500 && magnitude(880) < magnitude(440) * 0.1);
  } finally {
    service.stop();
    children.forEach((c) => c.kill());
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

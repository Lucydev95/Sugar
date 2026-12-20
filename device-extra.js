const { _electron } = require("playwright"),
  assert = require("node:assert");
const apps = [];
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova"][i]);
  return p;
}
const { execFileSync, spawn } = require("node:child_process");
const pactl = (...args) => execFileSync("pactl", args).toString().trim();
(async () => {
  const p = await open(1);
  await p.click("#setupOptions");
  await p.waitForSelector("#output option:nth-child(3)", { state: "attached" });
  const mod = pactl(
    "load-module",
    "module-null-sink",
    "sink_name=added",
    "sink_properties=device.description=Added",
  );
  try {
    await p.waitForFunction(() =>
      [...$("output").options].some((o) => o.text === "Added"),
    );
    console.log("New output detected");
  } finally {
    pactl("unload-module", mod);
  }
  await p.waitForFunction(
    () => ![...$("output").options].some((o) => o.text === "Added"),
  );
  console.log("Removed output detected");
  for (const [label, sink] of [
    ["Speakers", "speakers"],
    ["Headphones", "phones"],
  ]) {
    await p.selectOption("#output", { label });
    const rec = spawn("parec", [
      "--device=" + sink + ".monitor",
      "--rate=44100",
      "--channels=1",
      "--format=s16le",
      "--latency-msec=20",
    ]);
    let samples = 0;
    rec.stdout.on("data", (buf) => {
      for (let i = 0; i < buf.length - 1; i += 2)
        if (Math.abs(buf.readInt16LE(i)) > 300) samples++;
    });
    try {
      await p.waitForTimeout(500);
      await p.click("#testOutput");
      await p.waitForTimeout(1800);
      console.log(label, samples, "non-silent samples");
      assert(samples > 1000);
    } finally {
      rec.kill();
    }
  }
  await p.click("#close");
  await p.click("#setupOptions");
  await p.waitForFunction(() => $("output")?.value === "");
  console.log("Unsaved changes discarded");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

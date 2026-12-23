// "node performance-test.js logic" runs only the part that needs no desktop.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const { captureColor } = require("./app/gaming-main");
const { args } = require("./app/encoder");

function logic() {
  const env = { prefs: { performanceMode: false }, console, tr: require("./app/lang") };
  vm.createContext(env);
  vm.runInContext(fs.readFileSync("app/performance.js", "utf8"), env);
  const plain = (x) => JSON.parse(JSON.stringify(x));

  const draft = { size: 2160, fps: 120, mbps: 50, encoder: "auto" };
  assert.equal(env.streamProfile(draft), draft);
  const eased = env.streamProfile({ ...draft, performanceMode: true });
  assert.deepEqual(plain(eased), {
    size: 1080,
    fps: 30,
    mbps: 15,
    encoder: "auto",
    performanceMode: true,
  });
  assert.deepEqual(plain(env.streamProfile(eased)), plain(eased));
  const small = { size: 720, fps: 15, mbps: 4, performanceMode: true };
  assert.deepEqual(plain(env.streamProfile(small)), small);
  env.prefs.performanceMode = true;
  assert.equal(env.streamProfile(draft).fps, 30);
  assert.equal(
    env.streamProfile({ ...draft, performanceMode: false }).fps,
    120,
  );
  assert.equal(draft.fps, 120);

  const rates = env.paceRates(30);
  assert.deepEqual(plain(rates), [30, 24, 20]);
  assert.deepEqual(plain(env.paceRates(15)), [15]);
  for (const fps of rates)
    assert(
      args({
        driver: "nvenc",
        codec: "h264",
        w: 1920,
        h: 1080,
        fps,
        mbps: 15,
        format: "I420",
      }).includes(String(fps)),
    );
  let state = env.paceStart();
  const feed = (load, n) => {
    const levels = [];
    while (n--) {
      state = env.paceNext(state, load, rates.length);
      levels.push(state.level);
    }
    return levels;
  };
  assert.deepEqual(feed(99, 2), [0, 0]);
  feed(90, 1);
  assert.deepEqual(feed(99, 3), [0, 0, 1], "a dip restarts the count");
  assert.deepEqual(feed(90, 40), Array(40).fill(1), "the middle band holds");
  assert.deepEqual(feed(99, 20).slice(-1), [2], "stops at the last step");
  assert.deepEqual(feed(null, 20).slice(-1), [2], "no reading, no change");
  assert.deepEqual(feed(50, 8), [2, 2, 2, 2, 2, 2, 2, 1]);
  feed(99, 3);
  assert.equal(state.need, 16, "failed step up waits longer next time");
  assert.equal(feed(50, 15).at(-1), 2);
  assert.equal(feed(50, 1).at(-1), 1);
  // A GPU that is only busy at the higher rate must not make it flip back and forth.
  state = env.paceStart();
  let changes = 0;
  for (let i = 0, was = 0; i < 900; i++) {
    state = env.paceNext(state, state.level ? 70 : 99, 2);
    changes += state.level !== was;
    was = state.level;
  }
  assert(changes < 36, changes + " changes in an hour");
  assert.equal(env.busiest({ cpu: 5 }), null);
  assert.equal(env.busiest({ load: 40, enc: 97 }), 97);
  assert.equal(env.busiest({ load: NaN }), null);

  for (const strength of [0, 1, 25, 50, 100, 900, -4, NaN]) {
    const curve = env.hdrCurve(strength);
    let last = -1;
    for (let i = 0; i <= 1000; i++) {
      const v = env.correctLevel(i / 1000, curve);
      assert(v >= last && v >= 0 && v <= 1);
      last = v;
      if (!(strength > 0)) assert(Math.abs(v - i / 1000) < 1e-9);
    }
    assert.equal(env.correctLevel(0, curve), 0);
    assert.equal(env.correctLevel(1, curve), 1);
    for (const end of [0, 1])
      for (const v of env.correctColor([end, end, end], strength))
        assert(Math.abs(v - end) < 1e-9);
  }
  env
    .correctColor([0.2, 0.5, 0.9], 0)
    .forEach((v, i) => assert(Math.abs(v - [0.2, 0.5, 0.9][i]) < 1e-9));
  const faded = env.correctColor([0.5, 0.4, 0.4], 100);
  assert(faded[0] - faded[1] > 0.1, "color gets stronger");

  const hdr = {
      depthPerComponent: 10,
      colorSpace: "{primaries:BT2020, transfer:PQ, matrix:RGB, range:FULL}",
    },
    sdr = {
      depthPerComponent: 8,
      colorSpace: "{primaries:BT709, transfer:SRGB, matrix:RGB, range:FULL}",
    };
  const old = "10.0.22631",
    recent = "10.0.26100";
  assert.deepEqual(captureColor(hdr, "win32", old), {
    hdr: true,
    correct: true,
  });
  assert.equal(captureColor(hdr, "win32", recent).correct, false);
  assert.equal(captureColor(sdr, "win32", old).correct, false);
  assert.equal(captureColor(null, "win32", old).correct, false);
  assert.equal(captureColor(hdr, "linux", "6.8.0").correct, false);
  console.log("Profile, pacing, curve and HDR detection checks passed");
}

const apps = [],
  profiles = [];
async function open(i) {
  const { _electron } = require("playwright");
  const dir = process.cwd() + "/tmp" + process.pid + i;
  profiles.push(dir);
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--enable-unsafe-swiftshader",
      "--user-data-dir=" + dir,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const shot = (p, path) => process.env.SHOTS && p.screenshot({ path });
const colors = [
  [70, 80, 110],
  [170, 120, 110],
  [90, 150, 130],
  [200, 200, 190],
];
// Four colored quarters with a small moving part, so that frames keep coming.
const page = `<title>Orbit Run</title><style>body{margin:0;display:grid;grid-template:1fr 1fr/1fr 1fr;height:100vh}
b{position:fixed;left:0;width:12px;height:12px;background:#fff;animation:m 1s linear infinite}@keyframes m{to{left:90px}}</style>${colors
  .map((c) => `<i style="background:rgb(${c})"></i>`)
  .join("")}<b></b>`;
const sample = () => {
  const v = document.querySelector("#streams video"),
    c = document.createElement("canvas");
  if (!v?.videoWidth) return null;
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(v, 0, 0);
  return [
    [0.25, 0.3],
    [0.75, 0.3],
    [0.25, 0.75],
    [0.75, 0.75],
  ].map(([x, y]) => [
    ...g.getImageData(c.width * x, c.height * y, 1, 1).data.slice(0, 3),
  ]);
};
const close = (a, b, limit) =>
  a.every((c, i) => c.every((v, k) => Math.abs(v - b[i][k]) <= limit));

async function desktop() {
  const a = await open(1),
    b = await open(2);
  await a.fill("#title", "Test room");
  await a.fill("#port", process.env.PORT || "47931");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  await apps[0].evaluate(async ({ BrowserWindow }, html) => {
    const game = new BrowserWindow({
      width: 640,
      height: 400,
      useContentSize: true,
      autoHideMenuBar: true,
      frame: false,
      x: 0,
      y: 0,
      alwaysOnTop: true,
      webPreferences: { backgroundThrottling: false },
    });
    await game.loadURL("data:text/html," + encodeURIComponent(html));
  }, page);
  const share = async (options) => {
    await a.evaluate(() => void $("share").onclick());
    await a.waitForSelector("button[data-source]");
    await a.click("button:has-text('Games & windows')");
    await a.click("[title='Orbit Run']");
    await a.selectOption("#size", "720");
    await a.selectOption("#fps", options.fps || "15");
    await a.selectOption("#encoder", options.encoder || "webrtc");
    await a.selectOption("#hdrMode", options.hdr);
    await a.setChecked("#performanceMode", !!options.performance);
    if (options.shot) {
      await a.locator("#performanceMode").scrollIntoViewIfNeeded();
      await shot(a, options.shot);
    }
    await a.click("#begin");
    await a.waitForFunction(() => display?.active && !$("share").disabled);
    if (options.late) {
      await a.waitForFunction(() => correction.last);
      await a.evaluate(() => {
        window.realCorrect = correctFrame;
        correctFrame = () => {};
      });
      await a.waitForTimeout(1500);
    }
    await b.click("#live button:has-text('Watch')");
    await b.waitForFunction(
      () => document.querySelector("#streams video")?.videoWidth > 0,
    );
  };
  const settle = async (want, limit) => {
    let seen;
    for (let i = 0; i < 40; i++) {
      seen = await b.evaluate(sample);
      if (seen && close(seen, want, limit)) return seen;
      await b.waitForTimeout(250);
    }
    assert.fail(
      "viewer sees " +
        JSON.stringify(seen) +
        ", expected " +
        JSON.stringify(want),
    );
  };
  const stop = async () => {
    await a.click("#share");
    await a.waitForFunction(() => !display && !correction && !pace);
    await b.waitForFunction(() => !document.querySelector("#streams video"));
  };

  const mirrored = await a.evaluate(async () => {
    const p = hdrPainter(),
      size = 16,
      out = [];
    for (const strength of [0, 35, 100])
      for (let n = 0; n < 40; n++) {
        const rgb = [n * 6.5, 255 - n * 5, (n * 37) % 256].map(Math.round),
          c = new OffscreenCanvas(size, size),
          g = c.getContext("2d", { willReadFrequently: true });
        g.fillStyle = "rgb(" + rgb + ")";
        g.fillRect(0, 0, size, size);
        const f = new VideoFrame(c, { timestamp: n }),
          done = await p.paint(f, strength);
        const got = new Uint8Array(done.allocationSize());
        await done.copyTo(got);
        // Limited range BT.709, with one pair of color values after 256 pixels.
        const [r, green, blue] = correctColor(
            rgb.map((x) => x / 255),
            strength,
          ),
          y = 0.2126 * r + 0.7152 * green + 0.0722 * blue,
          want = [
            16 + 219 * y,
            128 + (224 * (blue - y)) / 1.8556,
            128 + (224 * (r - y)) / 1.5748,
          ];
        out.push(
          ...[got[0], got[256], got[257]].map((v, i) => Math.abs(v - want[i])),
        );
        f.close();
        done.close();
      }
    p.close();
    return Math.max(...out);
  });
  assert(mirrored <= 1.5, "shader differs by " + mirrored);
  console.log("shader matches the curve");

  // Reset restores the new settings, and the page fits the smallest window.
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.getTitle() === "-Sugar-")
      .setSize(900, 625),
  );
  await a.evaluate(() =>
    Object.assign(prefs, {
      performanceMode: true,
      hdrMode: "on",
      hdrStrength: 9,
    }),
  );
  await a.click("#options");
  await a.click(".tabs button:has-text('Screen sharing')");
  await a.click("#reset");
  await a.locator("#hdrStrength").scrollIntoViewIfNeeded();
  await shot(a, "performance-settings.png");
  assert(await a.evaluate(() => $("modal").scrollWidth <= innerWidth));
  await a.click("#save");
  await a.waitForFunction(
    () =>
      !prefs.performanceMode &&
      prefs.hdrMode === "auto" &&
      prefs.hdrStrength === 50,
  );
  console.log("settings reset passed");

  await share({ hdr: "off" });
  assert(
    await a.evaluate(
      () =>
        !correction &&
        !(screenTrack() instanceof MediaStreamTrackGenerator) &&
        !Object.hasOwn(screenTrack(), "stop") &&
        !document.documentElement.classList.contains("saving") &&
        !$("hdrAdjust"),
    ),
  );
  const before = await settle(colors, 15);
  await stop();
  console.log("off mode untouched", JSON.stringify(before));

  // The default mode must not touch a display that isn't HDR.
  await share({ hdr: "auto" });
  assert(await a.evaluate(() => !correction));
  await stop();

  await share({ hdr: "on" });
  const expected = await a.evaluate(
    (list) =>
      list.map((c) =>
        correctColor(
          c.map((x) => x / 255),
          prefs.hdrStrength,
        ).map((x) => x * 255),
      ),
    colors,
  );
  assert(!close(expected, colors, 20));
  const after = await settle(expected, 15);
  console.log("corrected", JSON.stringify(after));
  // Same color format as a direct capture. A range mismatch would change contrast.
  assert.equal(
    await b.evaluate(() => {
      const f = new VideoFrame(document.querySelector("#streams video"));
      try {
        return f.colorSpace.fullRange;
      } finally {
        f.close();
      }
    }),
    false,
  );
  const details = await a.evaluate(() => {
    window.original = correction.source;
    return { ...screenTrack().getSettings(), hint: screenTrack().contentHint };
  });
  assert.equal(details.displaySurface, "window");
  assert(
    details.width >= 64 && details.height >= 64 && details.frameRate <= 15,
  );
  assert.equal(details.hint, "motion");
  await a.click("#hdrAdjust");
  await a.waitForTimeout(700);
  await a.evaluate(() => {
    $("liveStrength").value = 100;
    $("liveStrength").oninput();
  });
  const strongest = await a.evaluate(
    (list) =>
      list.map((c) =>
        correctColor(
          c.map((x) => x / 255),
          100,
        ).map((x) => x * 255),
      ),
    colors,
  );
  await settle(strongest, 15);
  await a.waitForTimeout(400);
  await shot(a, "performance-hdr.png");
  await a.click("#close");
  await a.waitForFunction(
    () => JSON.parse(localStorage.sugarPrefs || "{}").hdrStrength === 100,
  );
  assert(
    await a.evaluate(async () => {
      correction.painter.paint = () => {
        throw Error("Simulated failure");
      };
      await new Promise((r) => setTimeout(r, 600));
      return correction.failed && screenTrack().readyState === "live";
    }),
  );
  await settle(colors, 15);
  await stop();
  assert.equal(await a.evaluate(() => original.readyState), "ended");
  console.log("live strength, failure fallback and cleanup passed");

  // A still screen delivers no new frames, but a late viewer needs one.
  await share({ hdr: "on", late: true });
  await settle(strongest, 15);
  await a.evaluate(() => (correctFrame = realCorrect));
  await stop();
  console.log("late viewer of a still screen gets the picture");

  // Automatic encoding reads the generated track directly.
  await share({ hdr: "on", encoder: "auto" });
  await settle(strongest, 15);
  console.log("automatic encoder:", await a.evaluate(() => hardwareStatus));
  await a.evaluate(() => {
    original = correction.source;
    original.stop();
    original.dispatchEvent(new Event("ended"));
  });
  await a.waitForFunction(() => !display && !correction);
  console.log("closing the source stops the share");

  // WebGL failure at the start shares the original picture.
  await a.evaluate(() => {
    window.realPainter = hdrPainter;
    hdrPainter = () => {
      throw Error("Simulated failure");
    };
  });
  await share({ hdr: "on" });
  assert(await a.evaluate(() => !correction));
  await settle(colors, 15);
  await stop();
  await a.evaluate(() => (hdrPainter = realPainter));

  await apps[0].evaluate(({ ipcMain }) => {
    ipcMain.removeHandler("metrics");
    ipcMain.handle("metrics", () => ({ cpu: 3, load: globalThis.load ?? 99 }));
  });
  await share({
    hdr: "on",
    fps: "60",
    performance: true,
    shot: "performance-picker.png",
  });
  assert.deepEqual(
    await a.evaluate(() => [
      activeProfile.size,
      activeProfile.fps,
      activeProfile.mbps,
      document.documentElement.classList.contains("saving"),
    ]),
    [720, 30, 15, true],
  );
  await a.evaluate(async () => {
    for (let i = 0; i < 6; i++) await readPace(pace);
  });
  const paced = await a.evaluate(() => ({
    fps: activeProfile.fps,
    limit: screenTrack().getConstraints().frameRate.max,
    sender: [...peers.values()][0].pc
      .getSenders()
      .find((s) => s.track === screenTrack())
      .getParameters().encodings[0].maxFramerate,
    text: $("live").innerText,
  }));
  assert.deepEqual([paced.fps, paced.limit, paced.sender], [20, 20, 20]);
  assert(paced.text.includes("20 fps · lowered from 30"), paced.text);
  await shot(a, "performance-live.png");
  await b.waitForTimeout(5000);
  const rate = await a.evaluate(() => [...peers.values()][0].report?.fps);
  assert(rate > 12 && rate <= 22, "viewer plays " + rate + " fps");
  await apps[0].evaluate(() => (globalThis.load = 40));
  await a.evaluate(async () => {
    for (let i = 0; i < 16; i++) await readPace(pace);
  });
  assert.equal(await a.evaluate(() => activeProfile.fps), 30);
  await stop();
  assert(
    await a.evaluate(
      () => !document.documentElement.classList.contains("saving"),
    ),
  );
  console.log(
    "performance mode paced to 20 fps (viewer " + rate + ") and back",
  );
}
(async () => {
  logic();
  if (process.argv[2] !== "logic") await desktop();
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(apps.map((x) => x.close().catch(() => {})));
    for (const dir of profiles)
      fs.rmSync(dir, { recursive: true, force: true });
  });

"use strict";
// node listen-test.js logic   settings, placement and limiter only
// node listen-test.js         adds three clients in one call
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
function logic() {
  const sandbox = {
    tr: require("./app/lang"),
    localStorage: {},
    prefs: {},
    peers: new Map(),
    notice() {},
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync("app/voice-listen.js", "utf8"), sandbox);
  const run = (code) => JSON.parse(vm.runInContext(code, sandbox));
  const read = (text) =>
    run(`JSON.stringify([...readEq(${JSON.stringify(text)})])`);
  for (const bad of [undefined, "", "{", "null", "5", "[]", '"x"'])
    assert.deepEqual(read(bad), []);
  assert.deepEqual(
    read(
      '{"a":[3,0,-4],"flat":[0,0,0],"short":[1,2],"text":["1",2,3],"nan":[null,1,1],"far":[99,-99,2.4],"obj":{},"tiny":[0.2,0,0],"__proto__":[1,1,1]}',
    ),
    [
      ["a", [3, 0, -4]],
      ["far", [12, -12, 2]],
      ["__proto__", [1, 1, 1]],
    ],
  );
  vm.runInContext('saveEq("a",[1,2,3]);saveEq("b",[0,0,1])', sandbox);
  assert.equal(sandbox.localStorage.voiceEq, '{"a":[1,2,3],"b":[0,0,1]}');
  vm.runInContext('saveEq("a",[0,0,0])', sandbox);
  assert.equal(sandbox.localStorage.voiceEq, '{"b":[0,0,1]}');

  const seats = (ids) =>
    ids.map((id) => run(`voiceSeat(${JSON.stringify(ids)},"${id}")`));
  assert.deepEqual(seats(["a"]), [0]);
  assert.equal(run('voiceSeat(["a","b"],"z")'), 0);
  assert.deepEqual(seats(["b", "a"]), seats(["a", "b"]).reverse());
  let reach = 0;
  for (const n of [2, 3, 4, 5, 12, 40]) {
    const all = seats([...Array(n)].map((_, i) => "m" + (100 + i)));
    for (let i = 0; i < n; i++) {
      assert(Math.abs(all[i] + all[n - 1 - i]) < 1e-9);
      assert(!i || all[i] > all[i - 1]);
    }
    assert(all[n - 1] >= reach && all[n - 1] <= 0.6 + 1e-9);
    reach = all[n - 1];
  }
  const three = seats(["a", "c", "e"]),
    four = seats(["a", "c", "d", "e"]);
  assert(four[0] < four[1] && four[1] < four[3] && three[1] === 0);

  for (const sampleRate of [44100, 48000, 96000]) {
    let Limiter;
    vm.runInNewContext(fs.readFileSync("app/voice-limiter.js", "utf8"), {
      sampleRate,
      AudioWorkletProcessor: class {
        port = {};
      },
      registerProcessor: (name, C) => (Limiter = C),
    });
    const limiter = new Limiter();
    let time = 0;
    function feed(ms, left, right, ceiling = 0.75) {
      const sent = [[], []],
        got = [[], []];
      for (let n = 0; n < (sampleRate * ms) / 1000; n += 128) {
        const input = [left, right].map((amp) =>
            Float32Array.from(
              { length: 128 },
              (_, i) =>
                amp * Math.sin((2 * Math.PI * 100 * (time + i)) / sampleRate),
            ),
          ),
          out = input.map(() => new Float32Array(128));
        time += 128;
        assert(limiter.process([input], [out], { ceiling: [ceiling] }));
        for (const c of [0, 1]) {
          sent[c].push(...input[c]);
          got[c].push(...out[c]);
        }
      }
      return { sent, got };
    }
    const top = (a) => a.reduce((m, n) => Math.max(m, Math.abs(n)), 0);
    const quiet = feed(100, 0.7, 0.2);
    for (const c of [0, 1])
      assert.deepEqual(quiet.got[c].slice(128), quiet.sent[c].slice(0, -128));
    const loud = feed(300, 3, 0.75);
    assert(top(loud.got[0]) <= 0.750001, "Limiter overshoot");
    assert(top(loud.got[0].slice(-sampleRate / 10)) > 0.72);
    // Linked channels keep a voice in its place.
    assert(Math.abs(top(loud.got[0]) / top(loud.got[1]) - 4) < 0.1);
    // The gain must hold still within a cycle, or low voices distort.
    const settled = loud.got[0].slice(-(sampleRate / 10)),
      source = loud.sent[0].slice(-(sampleRate / 10) - 128, -128);
    const gains = settled
      .map((n, i) => (Math.abs(source[i]) > 0.5 ? n / source[i] : 0))
      .filter(Boolean);
    assert(Math.max(...gains) / Math.min(...gains) < 1.02);
    feed(600, 0.5, 0.5);
    const after = feed(50, 0.5, 0.5);
    assert.deepEqual(after.got[0].slice(128), after.sent[0].slice(0, -128));
    const silent = [new Float32Array(128), new Float32Array(128)];
    limiter.process([[]], [silent], { ceiling: [1] });
    limiter.process([[]], [silent], { ceiling: [1] });
    assert.equal(top(silent[0]), 0);
    limiter.port.onmessage({ data: "stop" });
    assert.equal(limiter.process([[]], [silent], { ceiling: [1] }), false);
  }
  console.log("Saved values, placement, limiter and teardown logic passed");
}
logic();
if (process.argv[2] === "logic") return;

const { _electron } = require("playwright");
const apps = [];
async function open(i, name) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps[i] = app;
  const p = await app.firstWindow();
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => {
    console.log(name, e.message);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(name, m.text().slice(0, 160));
  });
  await p.fill("#nickname", name);
  return p;
}
const db = (n) => 20 * Math.log10(n);
const near = (got, want, slack, text) => {
  console.log("  " + text + ": " + got.toFixed(2) + " (" + want + ")");
  assert(Math.abs(got - want) <= slack, text + " " + got + " not " + want);
};
(async () => {
  const [a, b, c] = await Promise.all([
    open(0, "Mira"),
    open(1, "Nova"),
    open(2, "Kai"),
  ]);
  await a.fill("#port", "47931");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  async function join(p) {
    await p.click("#join");
    await p.fill("#url", invite);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  // Skip the microphone's own processing, so only the listening side counts.
  const speak = async (p) => {
    await p.click('[data-room="Lounge"]');
    await p.waitForSelector("#voice");
    await p.evaluate(() => {
      const osc = context.createOscillator();
      window.tone = context.createGain();
      window.pitch = osc.frequency;
      tone.gain.value = 0;
      osc.connect(tone).connect(mix);
      osc.start();
      prefs.gain = 0;
      applyVoice();
    });
  };
  const play = (p, level, hz) =>
    p.evaluate(
      ([level, hz]) => {
        tone.gain.value = level;
        if (hz) pitch.value = hz;
      },
      [level, hz],
    );
  await join(b);
  await a.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  await a.click('[data-room="Lounge"]');
  await a.waitForSelector("#voice");
  await speak(b);
  const nova = await b.evaluate(() => me);
  const id = (p) => p.evaluate(() => me);
  await a.evaluate(() => {
    // Highest level per ear, before the cutoff and after all shaping. The
    // receiver may be stereo or mono, the output always reaches both ears.
    window.probe = (id) => {
      const peer = peers.get(id);
      const tap = (node) => {
        const both = context.createGain(),
          split = context.createChannelSplitter(2);
        both.channelCount = 2;
        both.channelCountMode = "explicit";
        node.connect(both).connect(split);
        return [0, 1].map((ch) => {
          const meter = context.createAnalyser();
          meter.fftSize = 8192;
          split.connect(meter, ch);
          return meter;
        });
      };
      peer.taps = [...tap(peer.guard), ...tap(peer.listen.output)];
    };
    const values = new Float32Array(8192);
    window.read = (id) =>
      peers.get(id).taps.map((meter) => {
        meter.getFloatTimeDomainData(values);
        return [
          // Fade the edges, so whole cycles do not matter.
          Math.sqrt(
            values.reduce(
              (v, n, i) => v + (n * Math.sin((Math.PI * i) / 8192) ** 2) ** 2,
              0,
            ) / values.length,
          ),
          values.reduce((v, n) => Math.max(v, Math.abs(n)), 0),
        ];
      });
  });
  await a.waitForFunction((id) => !!peers.get(id).guard, nova);
  await a.evaluate((id) => probe(id), nova);
  // Average a few windows of [input, left, right], with the overall peak.
  async function measure(p, who, level, hz) {
    await play(p, level, hz);
    await a.waitForTimeout(700);
    const sum = [0, 0, 0, 0];
    let peak = 0;
    for (let i = 0; i < 5; i++) {
      await a.waitForTimeout(170);
      const now = await a.evaluate((id) => read(id), who);
      now.forEach(([rms], n) => (sum[n] += rms / 5));
      peak = Math.max(peak, now[2][1], now[3][1]);
    }
    assert(sum[0] > 0.001, "No voice arrived");
    return { left: db(sum[2] / sum[0]), right: db(sum[3] / sum[1]), peak };
  }
  const tones = [100, 1200, 8000];
  async function gains(want, slack, text) {
    for (const [i, hz] of tones.entries()) {
      const m = await measure(b, nova, 0.08, hz);
      near(m.left, want[i], slack, text + " " + hz + " Hz left dB");
      near(m.right, want[i], slack, text + " " + hz + " Hz right dB");
    }
  }
  await gains([0, 0, 0], 0.02, "Flat");

  const member = (p, name) =>
    p.locator(".roomMember").filter({ hasText: name });
  const openMixer = () => member(a, "Nova").click({ button: "right" });
  await openMixer();
  // Keyboard only, from the mute switch above.
  await a.focus("#localMute");
  await a.keyboard.press("Tab");
  assert.equal(await a.evaluate(() => document.activeElement.id), "eqReset");
  await a.keyboard.press("Tab");
  for (let i = 0; i < 9; i++) await a.keyboard.press("ArrowRight");
  await a.keyboard.press("Tab");
  await a.keyboard.press("Tab");
  for (let i = 0; i < 9; i++) await a.keyboard.press("ArrowLeft");
  assert.equal(await a.getByLabel("Bass").inputValue(), "9");
  assert.equal(
    await a.getByLabel("Treble").getAttribute("aria-valuetext"),
    "-9 decibels",
  );
  const stored = (p) => p.evaluate(() => localStorage.voiceEq);
  assert.deepEqual(JSON.parse(await stored(a)), { [nova]: [9, 0, -9] });
  await gains([8.7, 0, -8.3], 1, "Bass +9, treble -9");
  await a.getByRole("button", { name: "Less harsh" }).click();
  assert.equal(
    await a
      .getByRole("button", { name: "Less harsh" })
      .getAttribute("aria-pressed"),
    "true",
  );
  await gains([0, -2, -5.7], 0.8, "Less harsh");

  // A boost on a voice just under the cutoff stays under that cutoff.
  await a.evaluate((id) => {
    saveEq(id, [12, 12, 12]);
    peers.get(id).shoutLimit = 50;
    peers.get(id).levels();
  }, nova);
  const boosted = await measure(b, nova, 0.35, 100);
  assert(boosted.peak <= 0.501 && boosted.peak > 0.45, "Peak " + boosted.peak);
  await play(b, 0.9);
  await a.waitForFunction((id) => peers.get(id).cutOff, nova);
  await a.waitForTimeout(500);
  assert.equal(await a.evaluate((id) => read(id)[2][1], nova), 0);
  await a.evaluate((id) => {
    peers.get(id).shoutLimit = 0;
    peers.get(id).levels();
  }, nova);
  const open100 = await measure(b, nova, 0.7, 100);
  assert(open100.peak <= 1.001, "Peak " + open100.peak);
  console.log(
    "  Peaks with +12 dB: " +
      boosted.peak.toFixed(3) +
      " at cutoff 50, " +
      open100.peak.toFixed(3) +
      " with cutoff off",
  );
  await a.evaluate((id) => (peers.get(id).shoutLimit = 75), nova);

  await a.getByRole("button", { name: "Clearer voice" }).click();
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.getTitle() === "-Sugar-")
      .setSize(900, 625),
  );
  await a.waitForFunction(() => innerWidth <= 900);
  await a.locator(".eqPresets").scrollIntoViewIfNeeded();
  assert(
    await a.evaluate(() => {
      const box = $("modal").getBoundingClientRect();
      return [...document.querySelectorAll(".equalizer *")].every((n) => {
        const r = n.getBoundingClientRect();
        return r.left >= box.left && r.right <= box.right;
      });
    }),
    "Equalizer overflows",
  );
  await a.waitForTimeout(300);
  if (process.env.SHOTS)
    await a.screenshot({ path: process.env.SHOTS + "/mixer-small.png" });
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.getTitle() === "-Sugar-")
      .setSize(1210, 940),
  );
  await a.waitForFunction(() => innerWidth > 1100);
  await a.waitForTimeout(300);
  if (process.env.SHOTS)
    await a.screenshot({ path: process.env.SHOTS + "/mixer.png" });
  await a.click("#eqReset");
  assert.equal(await stored(a), "{}");
  await a.waitForTimeout(400);
  await gains([0, 0, 0], 0.02, "After reset");

  // Spatial voice
  const spatial = (on) =>
    a.evaluate((on) => {
      prefs.spatial = on;
      applyVoice();
    }, on);
  await spatial(true);
  let m = await measure(b, nova, 0.1, 440);
  near(m.left, 0, 0.05, "Alone in the centre, left dB");
  near(m.right, 0, 0.05, "Alone in the centre, right dB");
  await join(c);
  await a.waitForFunction(
    () =>
      [...peers.values()].filter((p) => p.dc?.readyState === "open").length ===
      2,
  );
  await speak(c);
  const kai = await id(c);
  await a.waitForFunction((id) => !!peers.get(id)?.guard, kai);
  await a.evaluate((id) => probe(id), kai);
  const [left, right] = nova < kai ? [nova, kai] : [kai, nova];
  const page = (who) => (who === nova ? b : c);
  const loudness = (m) =>
    db(Math.sqrt((10 ** (m.left / 10) + 10 ** (m.right / 10)) / 2));
  for (const [who, side] of [
    [left, 1],
    [right, -1],
  ]) {
    m = await measure(page(who), who, 0.1, 440);
    const text = side > 0 ? "Left seat" : "Right seat";
    near((m.left - m.right) * side, 4.9, 0.4, text + " ear difference dB");
    near(loudness(m), 0, 0.05, text + " loudness dB");
  }
  // Leaving the room moves the other person back to the centre.
  await c.click("#voice");
  await a.waitForFunction((id) => !member(id).voice, kai);
  await a.waitForTimeout(600);
  m = await measure(b, nova, 0.1, 440);
  near(m.left - m.right, 0, 0.05, "Alone again, ear difference dB");
  await a.evaluate(() => (window.musicRoom = () => true) && applyVoice());
  await a.waitForTimeout(500);
  await gains([0, 0, 0], 0.02, "Music room");
  await a.evaluate(() => {
    window.musicRoom = undefined;
    applyVoice();
  });
  await a.waitForTimeout(400);

  // Untouched stereo with spatial off, whatever the source.
  await spatial(false);
  const stereo = await a.evaluate(async () => {
    const id = "stereo-check",
      source = context.createChannelMerger(2),
      split = context.createChannelSplitter(2);
    const meters = [300, 700].map((hz, ch) => {
      const osc = context.createOscillator(),
        meter = context.createAnalyser();
      osc.frequency.value = hz;
      osc.connect(source, 0, ch);
      osc.start();
      split.connect(meter, ch);
      return [osc, meter];
    });
    const chain = listenChain(context, source);
    chain.output.connect(split);
    const peer = { user: { id }, shoutLimit: 0 };
    const top = () =>
      meters.map(([, meter]) => {
        const data = new Uint8Array(meter.frequencyBinCount);
        meter.getByteFrequencyData(data);
        return data.indexOf(Math.max(...data));
      });
    const wait = () => new Promise((ok) => setTimeout(ok, 700));
    const found = [];
    chain.update(peer);
    await wait();
    found.push(top());
    voiceEq.set(id, [2, 0, 0]);
    chain.update(peer);
    await wait();
    found.push(top());
    voiceEq.delete(id);
    chain.stop();
    meters.forEach(([osc]) => osc.stop());
    return found;
  });
  for (const [l, r] of stereo) assert(r > l * 2, "Channels mixed");

  // Leaving voice, rejoining and restarting.
  await a.evaluate((id) => saveEq(id, [9, 0, -9]), nova);
  await gains([8.7, 0, -8.3], 1, "Before leaving");
  await a.evaluate((id) => {
    window.oldChain = peers.get(id).listen;
    window.oldContext = context;
  }, nova);
  await a.click("#close");
  await a.click("#voice");
  await a.waitForFunction(
    () =>
      !mic &&
      [...peers.values()].every((p) => !p.listen && !p.guard) &&
      oldContext.state === "closed",
  );
  await a.evaluate((id) => oldChain.update(peers.get(id)), nova);
  await a.click('[data-room="Lounge"]');
  await a.waitForFunction((id) => !!peers.get(id).guard, nova);
  await a.evaluate((id) => probe(id), nova);
  await gains([8.7, 0, -8.3], 1, "After rejoining");
  await apps[0].close();
  const again = await open(0, "Mira");
  await again.waitForFunction(() => document.readyState === "complete");
  assert.deepEqual(await again.evaluate((id) => eqOf(id), nova), [9, 0, -9]);
  console.log(
    "Equalizer, persistence, boost ceiling, spatial seats, stereo and cleanup passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app?.close().catch(() => {});
  });

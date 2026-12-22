const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const { rooms, connect } = require("./app/room");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Room server: permissions, validation and persistence.
async function serverTest() {
  const db = rooms(fs.mkdtempSync(path.resolve("music-")));
  let server = await db.host({ title: "Music", port: 47893 });
  function open(who, owner) {
    const events = [];
    const socket = connect(
      server.invite("127.0.0.1"),
      who,
      (m) => events.push(m),
      () => events.push({ type: "gone" }),
      owner,
      who.repeat(64),
    );
    const take = async (type, condition = () => true) => {
      for (let n = 0; n < 200; n++) {
        const i = events.findIndex((m) => m.type === type && condition(m));
        if (i >= 0) return events.splice(i, 1)[0];
        await wait(25);
      }
      throw Error("Missing " + type);
    };
    return { ...socket, take };
  }
  const music = (c, key, value) => c.send({ type: "music", key, value });
  try {
    const a = open("A", server.owner),
      b = open("B"),
      c = open("C");
    const first = await a.take("welcome"),
      guest = (await b.take("welcome")).id,
      reader = (await c.take("welcome")).id;
    assert(!("music" in first.meta));
    // Rejected requests publish nothing, so the next update shows their effect.
    music(b, "Lounge", true);
    b.send({ type: "voice", active: false });
    await a.take("users", (m) =>
      m.users.some((u) => u.id === guest && u.voice === false),
    );
    music(a, "Missing", true);
    music(a, "general", true);
    music(a, "Lounge", "yes");
    music(a, "", true);
    a.send({ type: "music" });
    a.send({ type: "role", key: reader, value: "Reader" });
    let m = await c.take("social");
    assert.equal(m.meta.roles[reader], "Reader");
    assert(!("music" in m.meta));
    music(c, "Lounge", true);
    c.send({ type: "voice", active: false });
    await a.take("users", (m) =>
      m.users.some((u) => u.id === reader && u.voice === false),
    );
    a.send({ type: "role", key: guest, value: "Moderator" });
    m = await b.take("social", (m) => m.meta.roles[guest] === "Moderator");
    assert(!("music" in m.meta));
    music(b, "Lounge", true);
    m = await a.take("social", (m) => m.meta.music);
    assert.deepEqual(m.meta.music, { Lounge: true });
    b.send({ type: "channel", key: "voice", value: "Jam" });
    music(b, "Jam", true);
    await a.take("social", (m) => m.meta.music?.Jam);
    music(b, "Lounge", false);
    await a.take("social", (m) => m.meta.music?.Jam && !m.meta.music.Lounge);
    server.close();
    await a.take("gone");
    server = await db.host({ id: db.list()[0].id });
    const again = open("D");
    assert.deepEqual((await again.take("welcome")).meta.music, { Jam: true });
    again.close();
  } finally {
    server.close();
  }
  console.log("Music channel permissions, validation and restart passed");
}
const apps = [];
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  await p.waitForFunction(() => document.readyState === "complete");
  await p.evaluate(() => {
    Object.assign(prefs, { denoise: false, gate: 0 });
    // Tones differ per channel. Noise keeps the encoder busy.
    const ac = new AudioContext({ sampleRate: 48000 }),
      merge = ac.createChannelMerger(2);
    [440, 1000].forEach((hz, c) => {
      const osc = ac.createOscillator(),
        level = ac.createGain(),
        noise = ac.createBufferSource(),
        buffer = ac.createBuffer(1, 96000, 48000),
        data = buffer.getChannelData(0);
      for (let n = 0, x = c + 1; n < data.length; n++) {
        x = (x * 48271) % 2147483647;
        data[n] = (x / 2147483647 - 0.5) * 0.08;
      }
      noise.buffer = buffer;
      noise.loop = true;
      osc.frequency.value = hz;
      level.gain.value = 0.2;
      osc.connect(level).connect(merge, 0, c);
      noise.connect(merge, 0, c);
      osc.start();
      noise.start();
    });
    window.opened = [];
    window.realInput = devices.getUserMedia.bind(devices);
    window.inputMode = "tone";
    window.inputDelay = 0;
    devices.getUserMedia = async (options) => {
      opened.push(options.audio);
      await new Promise((r) => setTimeout(r, inputDelay));
      if (inputMode === "fail") throw Error("Busy device");
      if (inputMode === "real") return realInput(options);
      const dest = ac.createMediaStreamDestination();
      merge.connect(dest);
      return dest.stream;
    };
    // Amplitude of both tones per channel at the end of the listening chain.
    window.hear = async (output = [...peers.values()][0].listen.output) => {
      const        split = context.createChannelSplitter(2),
        taps = [0, 1].map((c) => {
          const a = context.createAnalyser();
          a.fftSize = 32768;
          split.connect(a, c);
          return a;
        });
      output.connect(split);
      await new Promise((r) => setTimeout(r, 1200));
      const levels = taps.map((a) => {
        const all = new Float32Array(a.fftSize),
          size = 4096;
        a.getFloatTimeDomainData(all);
        // Short windows, because a busy machine drops samples now and then.
        return [440, 1000].map((hz) => {
          const found = [];
          for (let start = 0; start < all.length; start += size) {
            let re = 0,
              im = 0,
              sum = 0;
            for (let n = 0; n < size; n++) {
              const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / size),
                t = (2 * Math.PI * hz * n) / context.sampleRate;
              re += all[start + n] * w * Math.cos(t);
              im += all[start + n] * w * Math.sin(t);
              sum += w;
            }
            found.push((2 * Math.hypot(re, im)) / sum);
          }
          return found.sort((x, y) => x - y)[found.length >> 1];
        });
      });
      output.disconnect(split);
      return levels;
    };
    window.audioRate = async (track) => {
      const pc = [...peers.values()][0].pc;
      track ??= [...peers.values()][0].voiceInput;
      const read = async () =>
        [...(await pc.getStats()).values()].find(
          (s) => s.type === "inbound-rtp" && s.trackIdentifier === track.id,
        );
      const x = await read();
      await new Promise((r) => setTimeout(r, 4000));
      const y = await read();
      return (
        ((y.bytesReceived - x.bytesReceived) * 8) / (y.timestamp - x.timestamp)
      );
    };
  });
  return p;
}
const dB = (x, y) => 20 * Math.log10(x / Math.max(y, 1e-7));
async function measure(p, title) {
  const [l, r] = await p.evaluate(() => hear());
  const kbps = await p.evaluate(() => audioRate());
  const separation = Math.min(dB(l[0], r[0]), dB(r[1], l[1]));
  console.log(
    title +
      ": separation " +
      separation.toFixed(1) +
      " dB, " +
      kbps.toFixed(0) +
      " kbps, level " +
      l[0].toFixed(3) +
      " / " +
      r[1].toFixed(3),
  );
  assert(l[0] > 0.03 && r[1] > 0.03, "Tones missing");
  return { separation, kbps };
}
const settled = (p, music) =>
  p.waitForFunction(
    (music) =>
      musicRoom() === music &&
      mic?.music === music &&
      voiceChain.music === music &&
      !inputSync,
    music,
  );
(async () => {
  await serverTest();
  const a = await open(1),
    b = await open(2);
  await a.fill("#port", "47892");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  async function join() {
    await b.click("#join");
    await b.fill("#url", invite);
    await b.click("#start");
    await b.waitForSelector("#room");
    for (const p of [a, b])
      await p.waitForFunction(
        () => [...peers.values()][0]?.dc?.readyState === "open",
      );
  }
  async function enter(name) {
    for (const p of [a, b]) {
      await p.click(`[data-room="${name}"]`);
      await p.waitForSelector("#voice");
    }
    for (const p of [a, b])
      await p.waitForFunction(() => !![...peers.values()][0].guard);
    await wait(1000);
  }
  // SDP rewriting keeps other lines and tolerates odd input.
  const sdp = await a.evaluate(() => {
    const audio =
      "m=audio 9 UDP/TLS/RTP/SAVPF 111 63 0\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10; stereo=0;useinbandfec=1\r\na=rtpmap:63 red/48000/2\r\na=fmtp:63 111/111\r\n";
    const full =
      "v=0\r\n" +
      audio +
      "m=video 9 UDP/TLS/RTP/SAVPF 96\r\na=fmtp:96 stereo=0\r\n" +
      audio;
    return {
      once: stereoSdp(full),
      twice: stereoSdp(stereoSdp(full)),
      bare: stereoSdp("v=0\nm=audio 9 X 7\na=rtpmap:7 OPUS/48000/2\n"),
      odd: ["", "v=0", "m=audio", "m=audio 0 X 0\r\n", null, 7].map(stereoSdp),
      junk: stereoSdp(undefined) === undefined,
    };
  });
  assert.equal(sdp.once, sdp.twice);
  assert.equal(
    sdp.once.match(
      /a=fmtp:111 minptime=10;useinbandfec=1;stereo=1;sprop-stereo=1\r\n/g,
    ).length,
    1,
  );
  assert(
    sdp.once.includes("sprop-stereo=1;maxaveragebitrate=160000\r\n") &&
      sdp.once.includes("a=fmtp:63 111/111\r\n") &&
      sdp.once.includes("a=fmtp:96 stereo=0\r\n"),
  );
  assert.equal(
    sdp.bare,
    "v=0\nm=audio 9 X 7\na=rtpmap:7 OPUS/48000/2\na=fmtp:7 stereo=1;sprop-stereo=1\n",
  );
  assert.deepEqual(sdp.odd, ["", "v=0", "m=audio", "m=audio 0 X 0\r\n", null, 7]);
  assert(sdp.junk);
  // Create a music channel with the switch.
  assert(await b.isHidden("#addVoice"));
  await a.click("#addVoice");
  await a.fill("#newChannel", "Jam");
  await a.check("#newMusic");
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT + "1.png" });
  await a.getByRole("button", { name: "Create voice channel" }).last().click();
  for (const p of [a]) await p.waitForFunction(() => musicRoom("Jam"));
  assert(
    await a.evaluate(() => {
      const b = document.querySelector('[data-room="Jam"]'),
        c = document.querySelector('[data-room="Lounge"]');
      return (
        b.querySelector("img").src.endsWith("music-2.svg") &&
        b.title.includes("Music quality") &&
        c.querySelector("img").src.endsWith("volume-2.svg") &&
        !c.title.includes("Music")
      );
    }),
  );
  // One client without the stereo changes, in both directions and both offer roles.
  for (const [old, now, name] of [
    [b, a, "guest"],
    [a, b, "host"],
  ]) {
    await old.evaluate(() => {
      window.keep = { stereoSdp, limitAudio };
      window.stereoSdp = (s) => s;
      window.limitAudio = async () => {};
    });
    await join();
    await enter("Jam");
    const to = await measure(old, "Older " + name + " receives");
    const from = await measure(now, "Older " + name + " sends");
    assert(to.separation < 3);
    assert(from.separation > 20 && from.kbps < 110);
    await old.evaluate(() => Object.assign(window, keep));
    await a.click("#voice");
    await b.click("#close").catch(() => {});
    await b.evaluate(() => leave());
    await a.waitForFunction(() => peers.size === 0);
  }
  await join();
  await enter("Lounge");
  let m = await measure(a, "Normal channel");
  assert(m.separation < 1 && m.kbps > 30 && m.kbps < 90);
  assert(
    await b.evaluate(() => {
      const o = opened.at(-1);
      return o.echoCancellation === true && !("channelCount" in o);
    }),
  );
  // Live toggle from Server settings while both are inside and one is muted.
  await b.click("#mic");
  await a.click("#manage");
  await a.getByRole("tab", { name: "Channels" }).click();
  await a.check('[data-music="Lounge"]');
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT + "2.png" });
  await a.click("#close");
  for (const p of [a, b]) await settled(p, true);
  assert(
    await b.evaluate(() => {
      const o = opened.at(-1);
      return (
        muted &&
        !mic.getAudioTracks()[0].enabled &&
        users.find((u) => u.id === me).voice &&
        o.channelCount.ideal === 2 &&
        o.echoCancellation === false &&
        o.noiseSuppression === false &&
        o.autoGainControl === false
      );
    }),
  );
  const [quiet] = await a.evaluate(() => hear());
  assert(quiet[0] < 0.001, "Muted mic was heard after reopening");
  await b.click("#mic");
  m = await measure(a, "Music channel");
  assert(m.separation > 20 && m.kbps > 200 && m.kbps < 290);
  // Stream audio is stereo too. Send tones over its transceiver directly.
  await b.evaluate(async () => {
    const p = [...peers.values()][0],
      stream = await devices.getUserMedia({ audio: { stream: true } });
    const game = p.pc.getTransceivers().find((t) => p.isGame(t));
    await game.sender.replaceTrack(stream.getAudioTracks()[0]);
  });
  const shared = await a.evaluate(async () => {
    const p = [...peers.values()][0],
      stream = new MediaStream([p.gameInput]);
    await new Promise((r) => setTimeout(r, 1000));
    const source = context.createMediaStreamSource(stream);
    return {
      levels: await hear(source),
      kbps: await audioRate(stream.getAudioTracks()[0]),
    };
  });
  console.log("Stream audio " + JSON.stringify(shared));
  assert(
    dB(shared.levels[0][0], shared.levels[1][0]) > 20 &&
      shared.kbps > 120 &&
      shared.kbps < 190,
  );
  await b.evaluate(() => updateMedia());
  // Saving settings keeps music options, also when a new device is chosen.
  const count = await b.evaluate(() => opened.length);
  await b.click("#options");
  await b.uncheck("#echo");
  await b.click("#save");
  await b.waitForSelector("#modal", { state: "hidden" });
  assert.equal(await b.evaluate(() => opened.length), count);
  await b.click("#options");
  await b.waitForFunction(() => $("input")?.options.length > 1);
  await b.selectOption("#input", { index: 1 });
  await b.click("#save");
  await b.waitForSelector("#modal", { state: "hidden" });
  assert(
    await b.evaluate(() => {
      const o = opened.at(-1);
      return !!o.deviceId?.exact && o.channelCount.ideal === 2;
    }),
  );
  await b.evaluate(() => (prefs.input = ""));
  // Fast switching settles on the last choice and closes every spare mic.
  await b.evaluate(() => {
    window.streams = [];
    const open = devices.getUserMedia;
    devices.getUserMedia = async (o) => {
      const s = await open(o);
      streams.push(s);
      return s;
    };
    inputDelay = 60;
  });
  await a.evaluate(async () => {
    for (let n = 0; n < 7; n++) {
      api.send({ type: "music", key: "Lounge", value: n % 2 === 1 });
      await new Promise((r) => setTimeout(r, 35));
    }
  });
  await settled(b, false);
  await b.evaluate(async () => {
    for (const name of ["Jam", "Lounge", "Jam", "Lounge", "Jam"]) {
      document.querySelector(`[data-room="${name}"]`).click();
      await new Promise((r) => setTimeout(r, 25));
    }
  });
  await settled(b, true);
  assert(
    await b.evaluate(
      () =>
        $("zone").value === "Jam" &&
        streams.every(
          (s) =>
            s === mic ||
            s.getAudioTracks().every((t) => t.readyState === "ended"),
        ) &&
        mic.getAudioTracks()[0].readyState === "live",
    ),
  );
  // Leaving while the mic reopens must not bring it back.
  await b.evaluate(() => {
    inputDelay = 300;
    document.querySelector('[data-room="Lounge"]').click();
    $("voice").click();
  });
  await wait(600);
  assert(
    await b.evaluate(
      () =>
        !mic &&
        !inputSync &&
        streams.every((s) =>
          s.getAudioTracks().every((t) => t.readyState === "ended"),
        ),
    ),
  );
  await b.click('[data-room="Lounge"]');
  await b.waitForSelector("#voice");
  await settled(b, false);
  // A failed reopen keeps the call and the old mic, with the new processing.
  await b.evaluate(() => {
    inputDelay = 0;
    inputMode = "fail";
    window.before = mic;
  });
  for (const p of [a, b]) await p.click('[data-room="Jam"]');
  for (const p of [a, b]) await settled(p, true);
  assert(await b.evaluate(() => mic === before));
  m = await measure(a, "Music channel after a failed reopen");
  assert(m.separation > 20 && m.kbps > 200);
  // The actual virtual device accepts both kinds of settings.
  // Without echo cancellation Chromium reuses an open mic and its processing,
  // so this also covers closing the old one first.
  await b.evaluate(() => {
    inputMode = "real";
    Object.assign(prefs, { echo: false, noise: true, auto: true });
  });
  for (const p of [a, b]) await p.click('[data-room="Lounge"]');
  await settled(b, false);
  await b.click('[data-room="Jam"]');
  await settled(b, true);
  const real = await b.evaluate(() => mic.getAudioTracks()[0].getSettings());
  console.log("Device channels " + real.channelCount);
  assert(
    !real.echoCancellation && !real.noiseSuppression && !real.autoGainControl,
  );
  assert.equal(real.channelCount, 2);
  // If the mic had to be closed and cannot be opened again, leave voice cleanly.
  await b.click('[data-room="Lounge"]');
  await settled(b, false);
  await b.evaluate(() => {
    const open = devices.getUserMedia;
    let calls = 0;
    devices.getUserMedia = async (o) => {
      if (calls++) {
        devices.getUserMedia = open;
        throw Error("Busy device");
      }
      return open(o);
    };
  });
  await b.click('[data-room="Jam"]');
  await b.waitForFunction(() => !mic && !inputSync && $("voice").hidden);
  await b.evaluate(() => (inputMode = "tone"));
  await b.click('[data-room="Lounge"]');
  await settled(b, false);
  await a.waitForFunction(
    () => $("zone").value === "Lounge" && !![...peers.values()][0].guard,
  );
  m = await measure(a, "Back in a normal channel");
  assert(m.separation < 1 && m.kbps > 30 && m.kbps < 90);
  console.log(
    "Stereo music channels, live toggle, mute, fast switching and fallback passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

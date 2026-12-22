const { _electron } = require("playwright"),
  assert = require("node:assert"),
  fs = require("node:fs"),
  { spawn, execFileSync } = require("node:child_process");
const apps = [],
  errors = [];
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
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(i, e.message);
  });
  await p.waitForFunction(() => document.readyState === "complete");
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// 16-bit WAV with a tone, or 32-bit float samples from a function.
function wav(seconds, { rate = 48000, pitch = 700, gain = 0.8, float } = {}) {
  const n = Math.round(seconds * rate),
    size = float ? 4 : 2,
    b = Buffer.alloc(44 + n * size);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * size, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(float ? 3 : 1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * size, 28);
  b.writeUInt16LE(size, 32);
  b.writeUInt16LE(size * 8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * size, 40);
  for (let i = 0; i < n; i++)
    if (float) b.writeFloatLE(float(i), 44 + i * 4);
    else
      b.writeInt16LE(
        Math.round(Math.sin((i / rate) * pitch * 6.28319) * gain * 32767),
        44 + i * 2,
      );
  return b;
}
// What a speaker really gets while something happens.
async function heard(sink, during) {
  const rec = spawn("parec", [
      "--device=" + sink + ".monitor",
      "--format=s16le",
      "--rate=48000",
      "--channels=1",
      "--latency-msec=20",
    ]),
    parts = [];
  rec.stdout.on("data", (d) => parts.push(d));
  await wait(500);
  await during();
  await wait(2600);
  rec.kill();
  const b = Buffer.concat(parts);
  let peak = 0;
  for (let i = 0; i + 1 < b.length; i += 2)
    peak = Math.max(peak, Math.abs(b.readInt16LE(i)) / 32768);
  return peak;
}
const status = (p) =>
  p.locator(".savebar .info").evaluate((e) => e.textContent);
const settings = async (p, id = "#options") => {
  await p.click(id);
  await p.click(".tabs button:has-text('Notifications')");
};
const saveAndClose = async (p) => {
  await p.click("#save");
  await p.waitForSelector("#modal", { state: "hidden" });
};
const sounds = [
  "soundMessage",
  "soundMention",
  "soundDm",
  "soundJoin",
  "soundLeave",
  "soundCall",
];

(async () => {
  const a = await open(1);
  // Damaged preferences must not stop Sugar or reach the audio code.
  await a.evaluate(() => {
    localStorage.sugarPrefs = JSON.stringify({
      notifySounds: "yes",
      quietDeaf: null,
      notifyVolume: "9e9",
      soundMessage: { a: 1 },
      soundMention: "constructor",
      soundDm: "own-<img>",
      soundJoin: 7,
    });
  });
  await a.reload();
  await a.waitForSelector("#setupOptions");
  assert.deepEqual(
    await a.evaluate(
      (keys) =>
        [...keys, "notifySounds", "quietDeaf", "notifyVolume"].map(
          (k) => prefs[k] === defaults[k],
        ),
      sounds,
    ),
    Array(9).fill(true),
  );

  // Built-in sounds: audible, no clipping, short, faded out and distinct.
  const built = await a.evaluate(async () => {
    const out = {};
    for (const id in builtInSounds) {
      const b = await renderSound(id),
        x = b.getChannelData(0),
        shape = [];
      // Energy per pitch band in six slices of the first 480 ms.
      for (let s = 0; s < 6; s++)
        for (let f = 180; f < 7000; f *= 1.26) {
          let re = 0,
            im = 0;
          for (let i = 0; i < 3840; i++) {
            const v = x[s * 3840 + i] || 0,
              w = (6.28319 * f * i) / 48000,
              h = 0.5 - 0.5 * Math.cos((6.28319 * i) / 3840);
            re += v * h * Math.cos(w);
            im += v * h * Math.sin(w);
          }
          shape.push(Math.hypot(re, im));
        }
      let peak = 0,
        rms = 0;
      for (const v of x) {
        peak = Math.max(peak, Math.abs(v));
        rms += v * v;
      }
      out[id] = {
        peak,
        rms: Math.sqrt(rms / x.length),
        seconds: b.duration,
        start: Math.abs(x[0]),
        end: Math.abs(x.at(-1)),
        shape,
      };
    }
    return out;
  });
  const names = Object.keys(built);
  assert(names.length >= 6);
  let closest = ["", 0];
  for (const id of names) {
    const s = built[id];
    assert(s.peak > 0.08 && s.peak < 0.5, id + " peak " + s.peak);
    assert(s.rms > 0.01 && s.seconds > 0.1 && s.seconds < 1.3, id);
    assert(s.start < 0.01 && s.end < 0.001, id + " clicks");
    for (const other of names.slice(names.indexOf(id) + 1)) {
      const t = built[other].shape,
        dot = (x, y) => x.reduce((n, v, i) => n + v * y[i], 0),
        same = dot(s.shape, t) / Math.sqrt(dot(s.shape, s.shape) * dot(t, t));
      if (same > closest[1]) closest = [id + "/" + other, same];
    }
  }
  console.log(
    names.map((n) => n + " " + built[n].peak.toFixed(2)).join(", "),
    "· closest pair",
    closest[0],
    closest[1].toFixed(2),
  );
  assert(closest[1] < 0.85);

  // The tab, by keyboard and pointer, at the smallest window.
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(900, 625),
  );
  await settings(a, "#setupOptions");
  await wait(400);
  await a.screenshot({ path: "Notifications.png" });
  const tabRow = await a.evaluate(() =>
    [...document.querySelectorAll("#content > .tabs button")].map((b) => ({
      cut: b.scrollWidth > b.clientWidth + 1,
      top: b.offsetTop,
    })),
  );
  assert.equal(new Set(tabRow.map((t) => t.top)).size, 1);
  assert(tabRow.length === 6 && tabRow.every((t) => !t.cut));
  await a.focus("#soundMessage");
  await a.keyboard.type("Arc");
  assert.equal(await a.inputValue("#soundMessage"), "arcade");
  await a.keyboard.press("Tab");
  const level = await heard("speakers", () => a.keyboard.press("Enter"));
  assert(level > 0.03 && level < 0.45, "preview peak " + level);
  // Nothing keeps running once a sound has ended.
  await a.waitForFunction(() => soundPlayer.ac === null);

  // Files that must be refused, each with a clear reason.
  const dir = process.cwd() + "/";
  const put = (name, data) => (fs.writeFileSync(dir + name, data), dir + name);
  const ff = (...args) =>
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args]);
  const tone = (s) => ["-f", "lavfi", "-i", "sine=600:d=" + s];
  // Opus piped to stdout has no length in its header.
  const stream = (s) =>
    execFileSync("ffmpeg", [
      "-loglevel",
      "error",
      ...tone(s),
      ...["-c:a", "libopus", "-b:a", "8k", "-f", "webm", "-"],
    ]);
  const refuse = async (file, text) => {
    await a.setInputFiles("#soundFile", file);
    await a.waitForFunction(
      () =>
        !/^(|Checking.*)$/.test(
          document.querySelector(".savebar .info").textContent,
        ),
    );
    const said = await status(a);
    assert(said.includes(text), file + ": " + said);
    assert.equal(await a.locator(".ownSound").count(), 0, file);
    await a.evaluate(
      () => (document.querySelector(".savebar .info").textContent = ""),
    );
  };
  const cannot = "can't play that file";
  await refuse(put("fake.mp3", "<script>alert(1)</script>".repeat(99)), cannot);
  await refuse(put("empty.wav", ""), cannot);
  await refuse(put("noise.ogg", require("crypto").randomBytes(9000)), cannot);
  await refuse(put("header.wav", wav(1).subarray(0, 40)), cannot);
  await refuse(put("long.wav", wav(8, { rate: 8000 })), "too long");
  await refuse(put("endless.webm", stream(600)), "too long");
  await refuse(put("huge.wav", wav(12)), "over 1 MB");
  await refuse(put("silent.wav", wav(1, { gain: 0 })), "silent");
  await refuse(put("nan.wav", wav(1, { float: () => NaN })), "silent");
  console.log("Preferences, built-in sounds, preview and bad files passed");

  // Cancel keeps nothing. Save keeps the choice, the volume and the file.
  const own = {
    name: "\u202e<img src=x onerror=alert(1)> my very long sound file name.wav",
    mimeType: "audio/wav",
    buffer: wav(0.6),
  };
  const add = async (file) => {
    const before = await a.locator(".ownSound").count();
    await a.setInputFiles("#soundFile", file);
    await a.waitForFunction(
      (n) => document.querySelectorAll(".ownSound").length === n + 1,
      before,
    ).catch(async (e) => {
      throw Error((file.name || file) + ": " + (await status(a)) + e.message);
    });
  };
  await add(own);
  await a.locator("#soundDm").selectOption({ index: 9 });
  assert((await a.inputValue("#soundDm")).startsWith("own-"));
  await a.click("#close");
  await a.waitForFunction(() => !$("modal").open);
  assert(
    await a.evaluate(() => prefs.soundDm === "glass" && !ownSounds.size),
  );
  await settings(a, "#setupOptions");
  assert.equal(await a.inputValue("#soundMessage"), "drop");
  assert.equal(await a.locator(".ownSound").count(), 0);
  await add(own);
  await add(put("spike.wav", wav(1, { float: (i) => (i === 9 ? 3e38 : 0.2) })));
  await add(put("quick.webm", stream(2)));
  ff(...tone(1), dir + "ding.mp3");
  ff(...tone(1), dir + "ding.ogg");
  await add(dir + "ding.mp3");
  await add(dir + "ding.ogg");
  const loud = await a.evaluate(async () => {
    const all = [];
    for (const [id, b] of soundBuffers)
      if (id.startsWith("own-"))
        all.push(
          Math.max(...(await b).getChannelData(0).map((v) => Math.abs(v))),
        );
    return all;
  });
  assert(loud.length === 5 && loud.every((n) => n > 0.05 && n < 0.41), loud);
  assert.equal(
    await a.evaluate(() => document.querySelectorAll("#content img[src=x]").length),
    0,
  );
  await a.click('.ownSound [title="Delete quick"]');
  await a.locator("#soundDm").selectOption({ index: 9 });
  await a.selectOption("#soundLeave", "off");
  await a.locator("#notifyVolume").evaluate((r) => {
    r.value = 100;
    r.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await a.locator(".ownSounds").scrollIntoViewIfNeeded();
  await a.evaluate(() => ($("modal").scrollTop = 1e5));
  await a.screenshot({ path: "Own-sounds.png" });
  await saveAndClose(a);
  await a.waitForFunction(() => ownSounds.size === 4);
  await wait(500);
  await a.reload();
  await a.waitForSelector("#setupOptions");
  await settings(a, "#setupOptions");
  await a.waitForFunction(
    () => document.querySelectorAll(".ownSound").length === 4,
  );
  assert((await a.inputValue("#soundDm")).startsWith("own-"));
  assert.equal(await a.inputValue("#soundLeave"), "off");
  assert.equal(await a.inputValue("#notifyVolume"), "100");
  const stored = await heard("speakers", () =>
    a.locator(".soundRow button").nth(2).click(),
  );
  assert(stored > 0.05, "stored sound " + stored);
  // Deleting a sound that is in use returns that event to its usual sound.
  await a.locator(".ownSound [title^=Delete]").first().click();
  assert.equal(await a.inputValue("#soundDm"), "glass");
  await a.click("#close");
  await a.waitForSelector("#modal", { state: "hidden" });
  assert(
    await a.evaluate(
      () => prefs.soundDm.startsWith("own-") && ownSounds.size === 4,
    ),
  );
  await settings(a, "#setupOptions");
  await a.uncheck("#notifySounds");
  assert(await a.isDisabled("#soundDm"));
  await a.click("#reset");
  assert(await a.isEnabled("#soundDm"));
  assert.deepEqual(
    await a.evaluate((keys) => keys.map((k) => $(k).value), sounds),
    ["drop", "bell", "glass", "rise", "fall", "pulse"],
  );
  assert.equal(await a.inputValue("#notifyVolume"), "60");
  await saveAndClose(a);
  console.log("Import, reload, delete, cancel, save and reset passed");

  // Two people.
  await a.fill("#nickname", "Mira");
  await a.fill("#title", "Listening room");
  await a.fill("#port", "47934");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  const b = await open(2);
  const say = async (p, text) => {
    await p.fill("#message", text);
    await p.press("#message", "Enter");
  };
  await say(a, "Before you came @Nova");
  await b.evaluate(() => {
    window.played = [];
    const real = playNotify;
    playNotify = (kind) => (played.push(kind), real(kind));
  });
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  await a.evaluate(() => {
    window.played = [];
    const real = playNotify;
    playNotify = (kind) => (played.push(kind), real(kind));
  });
  for (const p of [a, b])
    await p.waitForFunction(() =>
      [...peers.values()].some((x) => x.secure && x.dc?.readyState === "open"),
    );
  await b.waitForSelector("text=Before you came");
  await wait(500);
  assert.deepEqual(await b.evaluate(() => played), [], "history is silent");

  // Playwright pretends every page has focus, so pass on what the desktop says.
  const focus = async (on) => {
    await apps[on].evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.moveTop();
      w.focus();
    });
    for (const [i, app] of apps.entries()) {
      let now;
      for (let n = 0; n < 50 && now !== (i === on); n++) {
        await wait(60);
        now = await app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].isFocused(),
        );
      }
      assert.equal(now, i === on, "desktop focus");
      await [a, b][i].evaluate((v) => (document.hasFocus = () => v), now);
    }
  };
  // Runs one event and returns what A played for it.
  const after = async (act, ms = 900) => {
    await a.evaluate(() => {
      played.length = 0;
      latestSound = null;
      for (const o of [lastHeard, lastPlayed]) for (const k in o) delete o[k];
    });
    await act();
    await wait(ms);
    return a.evaluate(() => played.splice(0));
  };
  const is = async (what, act, expected) =>
    after(act).then((got) =>
      assert.deepEqual(got, expected, what + ": " + got),
    );

  await b.evaluate(() => (prefs.notifySounds = false));
  await focus(0);
  await is("own message", () => say(a, "Hello"), []);
  await is("channel being read", () => say(b, "Hi @Mira"), []);
  await b.click("#channels button:has-text('gaming')");
  await is("other channel", () => say(b, "Anyone up?"), ["message"]);
  await is("mention elsewhere", () => say(b, "@Mira you up?"), ["mention"]);
  await is(
    "edit",
    () =>
      b.evaluate(() => {
        const m = posts.findLast((m) => m.from === me);
        api.send({ type: "edit", key: keyOf(m), value: "@Mira edited" });
      }),
    [],
  );
  await b.click("#channels button:has-text('general')");
  await a.click("#friends");
  await is("chat behind a dialog", () => say(b, "Behind"), ["message"]);
  await a.click("#close");
  await is(
    "burst",
    async () => {
      for (let i = 0; i < 6; i++) await say(b, "Line " + i);
      await focus(1);
      for (let i = 0; i < 6; i++) await say(b, "More " + i);
      await say(b, "And @Mira");
    },
    ["message", "mention"],
  );
  await is("other window in front", () => say(b, "Knock"), ["message"]);
  await is(
    "same moment",
    () =>
      a.evaluate(() => {
        notifySound("join");
        notifySound("message");
        notifySound("mention");
        notifySound("dm");
      }),
    ["mention"],
  );

  // Rules from elsewhere, choices and switches.
  await is(
    "rule says no",
    async () => {
      await a.evaluate(() => {
        window.asked = [];
        window.usual = shouldNotify;
        // Alerts on the screen ask too, with a third argument.
        window.shouldNotify = (kind, info, card) => {
          if (!card) asked.push([kind, info.channel, info.from === info.message.from]);
          return kind !== "message";
        };
      });
      await say(b, "Muted");
      await wait(300);
      await say(b, "Loud @Mira");
    },
    ["mention"],
  );
  assert.deepEqual(await a.evaluate(() => asked), [
    ["message", "general", true],
    ["mention", "general", true],
  ]);
  await a.evaluate(() => void (window.shouldNotify = usual));
  await a.evaluate(() => (prefs.soundMessage = "off"));
  await is("event off", () => say(b, "Off"), []);
  await a.evaluate(() => {
    prefs.soundMessage = "drop";
    prefs.notifySounds = false;
  });
  await is("master switch", () => say(b, "Off @Mira"), []);
  await a.evaluate(() => (prefs.notifySounds = true));

  // Private messages.
  await b.locator("#members .person", { hasText: "Mira" }).click();
  await b.click("text=Private messages");
  const whisper = async (text) => {
    await b.fill("#dmText", text);
    await b.click("#dmSend");
  };
  await is("private message", () => whisper("psst"), ["dm"]);
  await focus(0);
  await is("private message while here", () => whisper("still"), ["dm"]);
  await a.locator("#members .person", { hasText: "Nova" }).click();
  await a.click("text=Private messages");
  await is("open conversation", () => whisper("here"), []);
  await focus(1);
  await is("conversation in the back", () => whisper("again"), ["dm"]);
  await a.click("#close");
  await b.click("#close");

  // Voice room.
  await is("not in voice", () => b.click('[data-room="Lounge"]'), []);
  await b.waitForFunction(() => !!mic);
  await is(
    "joining a room with someone in it",
    async () => {
      await a.click('[data-room="Lounge"]');
      await a.waitForFunction(() => !!mic && users.every((u) => u.voice));
    },
    [],
  );
  await is("friend leaves", () => b.click("#voice"), ["leave"]);
  await b.waitForFunction(() => !mic);
  await is(
    "friend joins",
    async () => {
      await b.click('[data-room="Lounge"]');
      await b.waitForFunction(() => !!mic);
    },
    ["join"],
  );
  // Nothing may reach the outgoing mix, and the chosen output gets the sound.
  for (const p of [a, b]) await p.click("#mic");
  await a.evaluate(() => {
    const node = context.createAnalyser(),
      box = new Float32Array(node.fftSize);
    context.createMediaStreamSource(mix.stream).connect(node);
    window.leak = 0;
    window.leakTimer = setInterval(() => {
      node.getFloatTimeDomainData(box);
      for (const v of box) leak = Math.max(leak, Math.abs(v));
    }, 15);
  });
  await wait(800);
  await a.evaluate(() => (leak = 0));
  const spoken = await heard("speakers", () => say(b, "Out loud @Mira"));
  assert(spoken > 0.03 && spoken < 0.5, "mention peak " + spoken);
  assert(
    (await a.evaluate(() => leak)) < 0.0005,
    "leak " + (await a.evaluate(() => leak)),
  );
  // The probe does notice something that belongs in the mix.
  await a.evaluate(() => effect(...effects[0].slice(1)));
  await wait(400);
  assert((await a.evaluate(() => leak)) > 0.02);
  await a.evaluate(() => clearInterval(leakTimer));
  await settings(a);
  await a.click(".tabs button:has-text('Voice')");
  await a.waitForSelector("#output option:nth-child(3)", { state: "attached" });
  await a.selectOption("#output", { label: "Headphones" });
  await saveAndClose(a);
  await wait(2500);
  let speakers;
  const phones = await heard("phones", async () => {
    speakers = heard("speakers", () => {});
    await wait(500);
    await say(b, "In your ears @Mira");
  });
  assert(phones > 0.03, "chosen output " + phones);
  assert((await speakers) < 0.002, "other output " + (await speakers));

  // Deafened.
  await a.click("#deafen");
  await is("deafened message", () => say(b, "Quiet"), []);
  await is("deafened mention", () => say(b, "@Mira"), ["mention"]);
  await is("deafened leave", () => b.click("#voice"), []);
  await a.evaluate(() => (prefs.quietDeaf = false));
  await is("quiet turned off", () => say(b, "Loud"), ["message"]);
  await a.click("#deafen");
  await a.evaluate(() => (prefs.quietDeaf = true));

  // Sharing all computer audio would carry the sound to viewers.
  await a.evaluate(() => {
    display = context.createMediaStreamDestination().stream;
    activeProfile = { shareAudio: "system" };
  });
  await is("sharing all sound", () => say(b, "Shh"), []);
  await a.evaluate(() => (activeProfile = { shareAudio: "app:4" }));
  await is("sharing one app", () => say(b, "Fine"), ["message"]);
  await a.evaluate(() => (display = activeProfile = null));

  // Party.
  await is(
    "party started",
    async () => {
      await b.click("#startParty");
      await b.fill("#partyTitle", "Night run");
      await b.uncheck("#partyVoice");
      await b.click("#partyCreate");
      await b.waitForSelector("#partyView");
    },
    ["call"],
  );
  await a.locator("#parties [data-party]").click();
  await a.waitForSelector("#partyView");
  await is("ready check", () => b.click("#partyCheck"), ["call"]);
  await focus(0);
  await is("channel behind a party", () =>
    b.evaluate(() =>
      api.send({
        type: "chat",
        channel: "general",
        id: crypto.randomUUID(),
        text: "Under the party",
        direct: [],
      }),
    ), ["message"]);
  await is("party chat in view", async () => {
    await b.fill("#partyText", "gl hf");
    await b.press("#partyText", "Enter");
  }, []);
  await a.click("#channels button:has-text('general')");
  await is("party chat elsewhere", async () => {
    await b.fill("#partyText", "gg");
    await b.press("#partyText", "Enter");
  }, ["message"]);

  // Coming back brings history, not noise.
  await a.evaluate(() => hangup());
  await b.evaluate(() => (played.length = 0));
  await b.evaluate(() => (prefs.notifySounds = true));
  await b.click("#exit");
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room:not([hidden])");
  await wait(1500);
  assert.deepEqual(await b.evaluate(() => played), []);
  await b.waitForFunction(() => soundPlayer.ac === null);
  await a.waitForFunction(() => soundPlayer.ac === null);
  assert.deepEqual(errors, []);
  console.log(
    "Messages, mentions, private messages, voice, party, rules, bursts, output choice and leak checks passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

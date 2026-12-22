const { _electron } = require("playwright"),
  assert = require("node:assert");
const apps = [];
const names = ["", "Mira", "Nova", "Kit"];
const profile = (i) => process.cwd() + "/tmp" + process.pid + i;
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + profile(i),
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => {
    errors.push(names[i] + ": " + e.message);
    console.log(i, e.message);
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", names[i]);
  // Record host events and every sound the app starts, without replacing either.
  await p.evaluate(() => {
    window.events = [];
    api.listen((m) => events.push(m));
    window.started = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      started.push(this.buffer?.duration || 0);
      return start.apply(this, args);
    };
  });
  return p;
}
const errors = [];
const fs = require("node:fs"),
  path = require("node:path");
// 2.5 s, 1 kHz, 16-bit mono. Large enough to need several upload chunks.
function wav(seconds = 2.5, rate = 44100) {
  const size = Math.round(seconds * rate) * 2,
    b = Buffer.alloc(44 + size);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + size, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(size, 40);
  for (let i = 0; i < size / 2; i++)
    b.writeInt16LE(
      Math.round(Math.sin((i / rate) * 2 * Math.PI * 1000) * 12000),
      44 + i * 2,
    );
  return b;
}
(async () => {
  const a = await open(1),
    b = await open(2),
    c = await open(3),
    all = [a, b, c];
  const latest = (p) =>
    p.evaluate(() => events.findLast((m) => m.type === "party")?.party ?? null);
  const until = (p, fn, arg) => p.waitForFunction(fn, arg);
  // Wait until the latest party state the host sent to p satisfies fn.
  async function state(p, fn) {
    for (let i = 0; i < 200; i++) {
      const party = await latest(p);
      if (party && fn(party)) return;
      await p.waitForTimeout(100);
    }
    assert.fail("Party state never matched " + fn);
  }
  // Packets of voice p has received from the named member.
  const heard = (p, name) =>
    p.evaluate(async (name) => {
      const peer = [...peers.values()].find((x) => x.user.name === name);
      let n = 0;
      for (const r of (await peer.pc.getStats()).values())
        if (r.type === "inbound-rtp" && r.kind === "audio")
          n += r.packetsReceived;
      return n;
    }, name);
  async function flowing(p, name, label) {
    const before = await heard(p, name);
    for (let i = 0; i < 40; i++) {
      await p.waitForTimeout(250);
      if ((await heard(p, name)) > before + 20) return;
    }
    assert.fail(label + ": no voice packets from " + name);
  }
  async function silent(p, name, label) {
    // Let packets already on the wire arrive before measuring.
    await p.waitForTimeout(500);
    const before = await heard(p, name);
    await p.waitForTimeout(1500);
    assert.equal((await heard(p, name)) - before, 0, label);
  }
  const zoneOf = (p, name) =>
    p.evaluate((name) => {
      const u = users.find((u) => u.name === name);
      return u?.voice ? u.zone || "Lounge" : null;
    }, name);
  const inZone = (p, zone, list) =>
    until(
      p,
      ([zone, list]) =>
        users
          .filter((u) => u.voice && u.zone === zone)
          .map((u) => u.name)
          .sort()
          .join() === list,
      [zone, list],
    );

  await a.fill("#port", "47894");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  for (const p of [b, c]) {
    await p.click("#join");
    await p.fill("#url", invite);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  for (const p of all) {
    await until(
      p,
      () =>
        peers.size === 2 &&
        [...peers.values()].every((x) => x.dc?.readyState === "open"),
    );
    await p.waitForSelector("#startParty");
    assert.equal(await p.locator("#parties [data-party]").count(), 0);
    assert(await p.isHidden("#partyView"));
  }
  // Positive control for the history check below.
  await a.fill("#message", "server line");
  await a.press("#message", "Enter");
  await until(b, () => posts.some((m) => m.text === "server line"));

  // Kit talks in the Lounge throughout, outside the party.
  await c.click('[data-room="Lounge"]');
  await until(c, () => !!mic);

  await a.click("#startParty");
  await a.fill("#partyTitle", "Friday raid");
  assert(await a.isChecked("#partyVoice"));
  await a.click("#partyCreate");
  await a.waitForSelector("#partyView");
  assert(await a.isHidden("#feed"));
  const party = await latest(a),
    zone = "Party: Friday raid",
    row = '#parties [data-party="' + party.id + '"]';
  assert.equal(party.zone, zone);
  await inZone(a, zone, "Mira");
  for (const p of [b, c]) {
    await p.waitForSelector(row);
    assert((await p.innerText(row)).includes("Friday raid"));
    assert(await p.isHidden("#partyView"));
  }
  await b.click(row);
  await b.waitForSelector("#partyView");
  // Joining may leave voice off, depending on the remembered choice.
  await b.waitForTimeout(1500);
  if (!(await b.evaluate(() => !!mic))) await b.click("#partyTalk");
  for (const p of all) await inZone(p, zone, "Mira,Nova");
  await flowing(a, "Nova", "party voice");
  await flowing(b, "Mira", "party voice");
  for (const p of [a, b])
    assert.equal(await p.evaluate(() => $("zone").value), zone);
  const audible = (p) =>
    p.evaluate(() =>
      [...peers.values()]
        .filter((x) => !x.audio.muted)
        .map((x) => x.user.name)
        .join(),
    );
  assert.equal(await audible(a), "Nova");
  assert.equal(await audible(b), "Mira");
  assert.equal(await audible(c), "");
  for (const name of ["Mira", "Nova"])
    await silent(c, name, "Kit received party voice from " + name);
  await silent(a, "Kit", "Mira received Lounge voice");
  console.log("Start, nav list, join and separate party voice passed");

  const say = async (p, text) => {
    await p.fill("#partyText", text);
    await p.click("#partySend");
  };
  const line = (p, text) =>
    p.locator("#partyChat article").filter({ hasText: text });
  await say(a, "secret plan alpha");
  await line(b, "secret plan alpha").waitFor();
  await say(b, "secret plan bravo");
  await line(a, "secret plan bravo").waitFor();
  for (const p of [a, b])
    for (const word of ["alpha", "bravo"])
      assert.equal(await line(p, "secret plan " + word).count(), 1);
  assert.equal(await b.inputValue("#partyText"), "");
  for (const p of all)
    assert(
      await p.evaluate(
        () =>
          !posts.some((m) => m.text.includes("secret plan")) &&
          !$("posts").textContent.includes("secret plan"),
      ),
    );
  assert(
    !(await c.evaluate(() => JSON.stringify(events))).includes("secret plan"),
  );
  const rooms = profile(1) + "/rooms",
    stored = fs
      .readdirSync(rooms)
      .map((f) => fs.readFileSync(path.join(rooms, f), "utf8"));
  assert(fs.readdirSync(rooms).some((f) => f.endsWith(".jsonl")));
  assert(stored.some((s) => s.includes("server line")));
  assert(!stored.some((s) => /secret plan|Friday raid/.test(s)));
  console.log("Party chat both ways, kept out of channels and history passed");

  await a.click("#partyCheck");
  await b.waitForSelector("#partyReady");
  await state(a, (p) => p.check && !p.check.done);
  const asking = await b.innerText("#partyCheckState");
  assert(asking.trim());
  await b.click("#partyReady");
  for (const p of [a, b]) {
    await state(p, (p) => p.check?.done && p.members.length === 2);
    await until(
      p,
      (asking) => $("partyCheckState").innerText !== asking,
      asking,
    );
  }
  assert(
    Object.values((await latest(b)).check.answers).every((v) => v === true),
  );
  console.log("Ready check passed");

  await a.fill("#partyGame", "Deep Rock");
  await a.click("#partyPropose");
  await b.locator("#partyGames [data-game]").waitFor();
  await b.fill("#partyGame", "Factorio");
  await b.click("#partyPropose");
  const game = (p, name) =>
    p.locator("#partyGames [data-game]").filter({ hasText: name });
  await game(a, "Factorio").waitFor();
  await until(a, () => document.querySelectorAll("[data-game]").length === 2);
  const pressed = (p, name) =>
    game(p, name).locator(".partyVote").getAttribute("aria-pressed");
  assert.equal(await pressed(a, "Deep Rock"), "true");
  assert.equal(await pressed(a, "Factorio"), "false");
  await game(a, "Factorio").locator(".partyVote").click();
  for (const p of [a, b])
    await state(p, (p) =>
      p.vote.games.some((g) => g.name === "Factorio" && g.votes.length === 2),
    );
  await until(
    a,
    () =>
      [...document.querySelectorAll("[data-game] .partyVote")].filter(
        (b) => b.getAttribute("aria-pressed") === "true",
      ).length === 2,
  );
  assert(await b.isHidden("#partyPick"));
  await a.click("#partyPick");
  for (const p of [a, b])
    await until(p, () => $("partyWinner").innerText.includes("Factorio"));
  await a.click("#partyRevote");
  await state(b, (p) => p.vote.open && p.vote.games.every((g) => !g.votes[0]));
  console.log("Propose, approval vote, pick and revote passed");

  await b.setInputFiles("#partySoundFile", {
    name: "Tada.wav",
    mimeType: "audio/wav",
    buffer: wav(),
  });
  await state(a, (p) => p.clips.length === 1);
  const clip = (await latest(a)).clips[0].id,
    sound = '#partySounds [data-clip="' + clip + '"]';
  for (const p of [a, b]) await p.waitForSelector(sound);
  // Real microphones go silent, so anything left in voice is a leaked sound.
  for (const p of [a, b])
    await p.evaluate(() => {
      connectInput(context.createMediaStreamDestination().stream);
      const meter = context.createAnalyser();
      [...peers.values()]
        .find((x) => ["Mira", "Nova"].includes(x.user.name))
        .guard.connect(meter);
      const values = new Float32Array(meter.fftSize);
      window.peak = () => {
        meter.getFloatTimeDomainData(values);
        return Math.max(...values.map(Math.abs));
      };
    });
  // Last microphone beeps may still be in flight.
  await a.waitForTimeout(1500);
  for (const p of [a, b]) await until(p, () => peak() < 0.001);
  const listen = (p) =>
    p.evaluate(() => {
      started.length = 0;
      window.leak = 0;
      window.probe = setInterval(() => (leak = Math.max(leak, peak())), 20);
    });
  for (const p of [a, b]) await listen(p);
  await b.click(sound);
  for (const p of [a, b])
    await until(p, () => started.some((d) => Math.abs(d - 2.5) < 0.1));
  await a.waitForTimeout(2800);
  for (const p of [a, b]) {
    assert.deepEqual(
      await p.evaluate(() => started.map((d) => Math.round(d * 10) / 10)),
      [2.5],
    );
    const leak = await p.evaluate(() => (clearInterval(probe), leak));
    assert(leak < 0.005, "Party sound also sent through voice: " + leak);
  }
  assert.equal(
    await c.evaluate(
      () => events.filter((m) => /^party-(play|clip)$/.test(m.type)).length,
    ),
    0,
  );
  // The meter would hear a sound that did go through voice.
  await a.evaluate(() => {
    const osc = context.createOscillator(),
      quiet = context.createGain();
    quiet.gain.value = 0.3;
    osc.connect(quiet).connect(boardGain);
    osc.start();
    osc.stop(context.currentTime + 2);
  });
  await until(b, () => peak() > 0.02);
  console.log("Shared sound upload, playback once each and no echo passed");

  await a.locator("#channels button").filter({ hasText: "gaming" }).click();
  await a.waitForSelector("#feed");
  assert(await a.isHidden("#partyView"));
  assert.equal(await zoneOf(a, "Mira"), zone);
  await say(b, "secret plan charlie");
  await a.click(row);
  await a.waitForSelector("#partyView");
  assert(await a.isHidden("#feed"));
  assert.equal(await line(a, "secret plan charlie").count(), 1);
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });

  await a.evaluate(() => {
    api.send({ type: "channel", key: "voice", value: "Raid" });
    api.send({
      type: "role",
      key: users.find((u) => u.name === "Kit").id,
      value: "Moderator",
    });
  });
  for (const p of all)
    await until(
      p,
      () =>
        meta.voice.includes("Raid") &&
        Object.values(meta.roles).includes("Moderator"),
    );
  for (const p of [a, b]) {
    assert.equal(await p.evaluate(() => $("zone").value), zone);
    await inZone(p, zone, "Mira,Nova");
    assert(await p.evaluate(() => !!mic));
  }
  await flowing(a, "Nova", "after server update");
  await flowing(b, "Mira", "after server update");
  await silent(c, "Mira", "Kit received party voice after server update");
  console.log("Channel switch and server changes keep party voice passed");

  // A stand-in stream, since a test display has no screen to pick.
  assert.equal(await b.locator("#partyStreams button").count(), 0);
  await a.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext("2d");
    window.painter = setInterval(() => {
      ctx.fillStyle = "hsl(" + (Date.now() % 360) + " 80% 50%)";
      ctx.fillRect(0, 0, 320, 180);
    }, 50);
    activeProfile = { name: "Test", size: 180, fps: 20 };
    display = canvas.captureStream(20);
    updateMedia();
  });
  const watch = b.locator("#partyStreams button");
  await watch.waitFor();
  assert((await b.innerText("#partyStreams")).includes("Mira"));
  await b.waitForSelector("#partyStreams .thumb img[src^='data:image/webp']");
  assert(await b.isHidden("#live"));
  if (process.env.SHOT)
    await b.screenshot({ path: process.env.SHOT.replace(".png", "-live.png") });
  await watch.click();
  await until(
    b,
    () => [...peers.values()].find((x) => x.user.name === "Mira").watching,
  );
  await a.evaluate(() => {
    clearInterval(painter);
    stopShare();
  });
  await watch.waitFor({ state: "detached" });
  assert(await b.isVisible("#partyView"));
  console.log("Party stream previews, watch and stop passed");

  // Posting a clip during the party adds it to the reel.
  const film = (p) =>
    p.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const ctx = canvas.getContext("2d"),
        rec = new MediaRecorder(canvas.captureStream(20)),
        parts = [];
      const paint = setInterval(() => {
        ctx.fillStyle = "hsl(" + (Date.now() % 360) + " 80% 50%)";
        ctx.fillRect(0, 0, 320, 180);
      }, 50);
      rec.ondataavailable = (e) => parts.push(e.data);
      rec.start();
      await new Promise((r) => setTimeout(r, 1200));
      await new Promise((r) => {
        rec.onstop = r;
        rec.stop();
      });
      clearInterval(paint);
      postClip({ blob: new Blob(parts, { type: "video/webm" }), seconds: 1 });
      return [...sharedClips.keys()].at(-1);
    });
  const shown = (id) => `#partyReel [data-highlight="${id}"]`;
  const first = await film(a),
    second = await film(b);
  for (const p of [a, b])
    for (const id of [first, second]) await p.waitForSelector(shown(id));
  assert.equal(await c.locator("#partyReel > *").count(), 0);
  if (process.env.SHOT) {
    await b.locator("#partyPlayReel").scrollIntoViewIfNeeded();
    await b.screenshot({ path: process.env.SHOT.replace(".png", "-reel.png") });
  }
  await b.click("#partyPlayReel");
  await b.waitForFunction(() =>
    $("partyReelTitle").textContent.startsWith("2 of 2"),
  );
  await b.waitForSelector("#modal", { state: "hidden" });
  assert(await b.evaluate((id) => sharedClips.get(id).blob.size > 0, first));
  // Mira is the server owner, so she can take anyone's clip off the reel.
  assert(await b.isHidden(shown(first) + " .partyRemove"));
  await a.click(shown(second) + " .partyRemove");
  await b.waitForSelector(shown(second), { state: "detached" });
  await b.click("#partyAddClips");
  await a.waitForSelector(shown(second));
  await a.evaluate((id) => removeClip(id), first);
  await b.waitForSelector(shown(first), { state: "detached" });
  await until(b, () => !document.querySelector("#partyPlayReel:not([hidden])"));
  console.log("Highlight reel, play all, remove and add back passed");

  await a.click("#partyLeave");
  await a.waitForSelector("#partyView", { state: "hidden" });
  await a.waitForSelector("#feed");
  await until(a, () => !mic && $("voice").hidden);
  for (const p of all) await inZone(p, zone, "Nova");
  assert.equal(await zoneOf(b, "Mira"), null);
  assert.notEqual(await a.evaluate(() => $("zone").value), zone);
  assert(await a.isVisible(row));
  await state(b, (p) => p.members.length === 1 && p.leader === p.members[0]);
  await b.waitForSelector("#partyPick");
  await b.click("#partyLeave");
  await until(b, () => !mic && $("voice").hidden);
  for (const p of all) {
    await until(
      p,
      () => !document.querySelectorAll("#parties [data-party]").length,
    );
    assert(await p.isHidden("#partyView"));
  }
  assert.equal(await zoneOf(a, "Kit"), "Lounge");
  // Ordinary voice still works afterwards.
  await a.click('[data-room="Lounge"]');
  await flowing(c, "Mira", "Lounge after the party");
  // Ending a party for everyone asks first.
  await a.evaluate(() =>
    api.send({
      type: "role",
      key: users.find((u) => u.name === "Kit").id,
      value: "Member",
    }),
  );
  await until(c, () => !manager());
  await b.click("#startParty");
  await b.fill("#partyTitle", "Last round");
  await b.uncheck("#partyVoice");
  await b.click("#partyCreate");
  await b.waitForSelector("#partyView");
  await c.locator("#parties [data-party]").click();
  await c.waitForSelector("#partyView");
  assert(await c.isHidden("#partyEnd"));
  await b.click("#partyEnd");
  assert(await c.isVisible("#partyView"));
  await b.click("#partyEndNow");
  for (const p of [b, c])
    await p.waitForSelector("#partyView", { state: "hidden" });
  assert.deepEqual(errors, []);
  console.log("Leave, hang up, leader handover and party close passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

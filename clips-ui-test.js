// Two clients on a Windows or X11 desktop with a window manager, ffprobe and python3 with libXtst (X11).
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const apps = [],
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-clips-")),
  shots = process.env.SHOTS;
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + path.join(dir, "client" + i),
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => {
    console.log(i, e.message);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await app.evaluate(({ app }, to) => app.setPath("videos", to), dir);
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const shot = (p, name) =>
  shots && p.screenshot({ path: path.join(shots, name + ".png") });
const saved = () => {
  const at = path.join(dir, "Sugar");
  return fs.existsSync(at) ? fs.readdirSync(at) : [];
};
function duration(name) {
  return Number(
    execFileSync("ffprobe", [
      ..."-v error -show_entries format=duration -of csv=p=0".split(" "),
      path.join(dir, "Sugar", name),
    ]),
  );
}
async function savedFile(count) {
  for (let i = 0; i < 60 && saved().length < count; i++)
    await new Promise((r) => setTimeout(r, 100));
  assert.equal(saved().length, count);
  await new Promise((r) => setTimeout(r, 400));
  return saved().sort().at(-1);
}
const digest = (p, id) =>
  p.evaluate(async (id) => {
    const bytes = await sharedClips.get(id).blob.arrayBuffer();
    return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).join();
  }, id);
(async () => {
  const a = await open(1),
    b = await open(2);
  await a.fill("#port", process.env.PORT || "47921");
  await a.fill("#title", "Moon Club");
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
  await join();
  await apps[0].evaluate(async ({ BrowserWindow }, file) => {
    const game = new BrowserWindow({ width: 1280, height: 720 });
    await game.loadFile(file);
    // The fixture stands still. Real games keep drawing.
    await game.webContents.executeJavaScript(
      `const s=document.querySelector("span");setInterval(()=>{s.style.opacity=Math.random()},50);0`,
    );
  }, process.cwd() + "/game-fixture.html");
  await a.bringToFront();
  await a.click("#share");
  await a.click("button:has-text('Games & windows')");
  await a.click("[title='Orbit Run']");
  await a.selectOption("#size", "720");
  await a.selectOption("#fps", "15");
  await a.click("#begin");
  await a.waitForFunction(() => display?.active);
  // Four seconds instead of thirty keeps this test short.
  await a.evaluate(() => {
    clipChoices.unshift(4);
    prefs.clipSeconds = 4;
    window.clipEvents = 0;
    window.addEventListener("sugar:clips", () => window.clipEvents++);
  });
  async function replay() {
    await a.click("#gaming");
    await a.click("#askReplay");
    await b.waitForSelector("#allowRecording");
    assert(await a.evaluate(() => !request.live && !request.buffers.length));
    const text = await b.innerText("#consent");
    assert(text.includes("last 4 seconds"), text);
    assert(text.includes("posted to this server"), text);
  }
  await a.click("#gaming");
  assert.equal(await a.inputValue("#clipSeconds"), "4");
  assert(!(await a.isChecked("#clipKey")));
  await a.locator("#clipOptions").scrollIntoViewIfNeeded();
  await shot(a, "gaming");
  await a.click("#close");
  await a.evaluate(() => {
    const ac = new AudioContext(),
      out = ac.createMediaStreamDestination(),
      tone = ac.createOscillator();
    tone.connect(out);
    tone.start();
    display.addTrack(out.stream.getAudioTracks()[0]);
  });
  await replay();
  await shot(b, "consent");
  await b.click("#allowRecording");
  await a.waitForSelector("#saveReplay");
  await a.waitForFunction(() => request.buffers[0].ring.seconds >= 4);
  // The game's sound ends mid-replay. The replay has to survive that.
  await a.evaluate(() => {
    const track = display.getAudioTracks()[0];
    display.removeTrack(track);
    track.stop();
  });
  await a.waitForTimeout(4000);
  assert(await a.evaluate(() => request?.live), "Replay ended with the sound");
  await a.click("#saveReplay");
  await a.waitForSelector("#clipPost");
  await a.waitForFunction(
    () => document.querySelector(".clipVideo").readyState >= 2,
  );
  await shot(a, "preview");
  assert.equal(saved().length, 0);
  await a.click("#clipDisk");
  const first = duration(await savedFile(1));
  assert(first >= 3.7 && first < 7, "Saved " + first);
  await a.waitForFunction(() => !$("modal").open && request?.live);
  console.log("Consent text, preview and saving passed,", first, "s");

  async function post() {
    await a.click("#saveReplay");
    await a.click("#clipPost");
    return a.evaluate(() => [...sharedClips.keys()].at(-1));
  }
  const id = await post();
  assert(await a.evaluate(() => request.live && clipEvents === 1));
  await b.waitForSelector("#clipStrip .clipPlay");
  const seen = await b.evaluate((id) => ({ ...sharedClips.get(id) }), id);
  assert.equal(seen.blob, null);
  assert.equal(seen.name, "Mira");
  assert(seen.seconds >= 4 && seen.seconds < 8);
  await b.click("#clipStrip .clipPlay");
  await b.waitForFunction(
    () => document.querySelector(".clipVideo")?.currentTime > 0.5,
  );
  assert(
    await b.evaluate(() => {
      const v = document.querySelector(".clipVideo");
      return v.videoWidth > 0 && v.duration > 3.7 && v.duration < 7;
    }),
  );
  await shot(b, "playing");
  await b.click("#close");
  assert.equal(await digest(a, id), await digest(b, id));
  await b.click("#clipStrip .clipSave");
  await savedFile(2);
  await shot(b, "strip");
  console.log("Posting, fetching, playing and saving on the other side passed");

  // The channel serves nothing but clips its owner posted, one at a time.
  const refused = await b.evaluate(async (id) => {
    const p = [...peers.values()][0];
    const attempt = (request, twice) =>
      new Promise((done) => {
        const c = p.pc.createDataChannel("sugar-clip");
        let got = 0;
        c.onmessage = () => got++;
        c.onopen = () => {
          c.send(request);
          if (twice) c.send(request);
        };
        c.onclose = () => done(got);
      });
    return [
      await attempt(crypto.randomUUID()),
      await attempt("../" + id),
      await attempt(id, true),
    ];
  }, id);
  assert.deepEqual(refused.slice(0, 2), [0, 0]);
  assert(refused[2] <= 2, "Repeated request got " + refused[2]);
  await b.evaluate((id) => {
    const p = [...peers.values()][0],
      clip = { type: "clip", game: "", seconds: 5, size: 5 };
    for (const bad of [
      { id: "x" },
      { id: crypto.randomUUID(), size: 1e12 },
      { id: crypto.randomUUID(), seconds: "5" },
      { id: crypto.randomUUID(), game: "x".repeat(81) },
      { id: crypto.randomUUID(), size: -1 },
    ])
      p.control({ ...clip, ...bad });
    p.control({ type: "clipRemoved", id });
  }, id);
  await a.waitForTimeout(300);
  assert.equal(await a.evaluate(() => sharedClips.size), 1);

  // Leaving cancels replay. A later visitor still sees the clip.
  await a.click("#saveReplay");
  await a.waitForSelector("#clipPost");
  await b.click("#exit");
  await a.waitForFunction(() => !request && !$("modal").open);
  assert.equal(await b.evaluate(() => sharedClips.size + clipFetches.size), 0);
  await join();
  await b.waitForSelector("#clipStrip .clipPlay");
  assert(await b.evaluate((id) => sharedClips.get(id).blob === null, id));
  await b.evaluate((id) => fetchClip(id), id);
  assert.equal(await digest(a, id), await digest(b, id));
  await a.click("#clipStrip .clipRemove");
  await b.waitForSelector("#clipStrip", { state: "hidden" });
  assert.equal(await b.evaluate(() => sharedClips.size), 0);
  console.log("Refused requests, membership change, late join, removal passed");

  // An older app answers without `share`.
  await b.evaluate(() => {
    window.currentTell = tell;
    tell = (to, { id, action }) => window.currentTell(to, { id, action });
  });
  await replay();
  await b.click("#allowRecording");
  await a.waitForFunction(() => request?.buffers[0]?.ring.seconds > 2);
  await a.click("#saveReplay");
  await a.waitForSelector("#clipDisk");
  assert.equal(await a.locator("#clipPost").count(), 0);
  await shot(a, "old-client");
  // Withdrawal also takes the clip that is still in the preview.
  await b.click("#denyRecording");
  await a.waitForFunction(() => !request && !$("modal").open && !clipDraft);
  assert.equal(saved().length, 2);
  await b.evaluate(() => (tell = window.currentTell));
  console.log("Older client and withdrawal during preview passed");

  await a.click("#gaming");
  await a.check("#clipKey");
  await a.click("#close");
  const registered = () =>
    apps[0].evaluate(({ globalShortcut }) =>
      globalShortcut.isRegistered("CommandOrControl+Alt+C"),
    );
  assert(!(await registered()));
  await replay();
  await b.click("#allowRecording");
  await a.waitForFunction(() => request?.buffers[0]?.ring.seconds > 2);
  assert(await registered());
  await a.evaluate(() => {
    window.cues = [];
    voiceCue = (notes) => window.cues.push(notes);
  });
  await b.bringToFront();
  const windows = process.platform === "win32";
  execFileSync(windows ? "python" : "python3", [
    "-c",
    windows
      ? `import ctypes as c
press=c.windll.user32.keybd_event
for k in (0x11,0x12,0x43):press(k,0,0,0)
for k in (0x43,0x12,0x11):press(k,0,2,0)`
      : `import ctypes as c
x=c.CDLL('libX11.so.6')
t=c.CDLL('libXtst.so.6')
x.XOpenDisplay.restype=c.c_void_p
display=c.c_void_p(x.XOpenDisplay(None))
keys=[x.XKeysymToKeycode(display,k) for k in (0xffe3,0xffe9,0x63)]
for k in keys:t.XTestFakeKeyEvent(display,k,1,1)
for k in reversed(keys):t.XTestFakeKeyEvent(display,k,0,1)
x.XSync(display,False)`,
  ]);
  await a.waitForFunction(() => window.cues.length === 1);
  assert.deepEqual(await a.evaluate(() => window.cues[0]), [660, 880]);
  assert(await a.evaluate(() => !$("modal").open && request.live));
  assert(duration(await savedFile(3)) > 1.5);
  await a.click("#share");
  await a.waitForFunction(() => !request);
  assert(!(await registered()));
  console.log("Shortcut passed");

  // Two clips from Nova. Mira only fetches the first before Nova leaves.
  const [kept] = await b.evaluate(() => {
    const bytes = new Uint8Array(3000000);
    bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
    const blob = new Blob([bytes], { type: "video/webm" });
    postClip({ blob, seconds: 5 });
    postClip({ blob, seconds: 6 });
    return [...sharedClips.keys()];
  });
  await a.waitForFunction(() => sharedClips.size === 2);
  await a.evaluate((id) => fetchClip(id), kept);
  await a.evaluate(() =>
    api.send({
      type: "role",
      key: users.find((u) => u.id !== me).id,
      value: "Reader",
    }),
  );
  for (const p of [a, b])
    await p.waitForFunction(
      () => roleOf(users.find((u) => u.name === "Nova").id) === "Reader",
    );
  await b.evaluate(() => {
    postClip({ blob: new Blob(["x"], { type: "video/webm" }), seconds: 5 });
    [...peers.values()][0].control({
      type: "clip",
      id: crypto.randomUUID(),
      game: "",
      seconds: 5,
      size: 5,
    });
  });
  await a.waitForTimeout(300);
  assert.deepEqual(
    await Promise.all([a, b].map((p) => p.evaluate(() => sharedClips.size))),
    [2, 2],
  );
  await b.click("#exit");
  await a.waitForFunction(() => sharedClips.size === 1);
  assert(
    await a.evaluate((id) => sharedClips.get(id)?.blob.size === 3e6, kept),
  );
  await a.evaluate(() => leave());
  assert.equal(await a.evaluate(() => sharedClips.size), 0);
  assert(await a.isHidden("#clipStrip"));
  console.log("Reader role, departed poster and cleanup passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  });

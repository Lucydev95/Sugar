const { _electron } = require("playwright"),
  assert = require("node:assert");
const apps = [];
async function open(i) {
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
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(45000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova", "Guest"][i]);
  return p;
}
(async () => {
  const a = await open(1),
    b = await open(2);
  await a.screenshot({ path: "sugar-home.png" });
  await a.fill("#port", process.env.PORT || "47883");
  await a.fill("#title", "Moon Club");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  await a.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  console.log("data open");
  await apps[0].evaluate(
    ({ app }, dir) => app.setPath("videos", dir),
    process.cwd(),
  );
  assert.equal(
    await a.evaluate(() => api.version()),
    require("./app/package.json").version,
  );
  await a.click("#gaming");
  await a.click("#overlay");
  await apps[0].waitForEvent("window", { timeout: 3000 }).catch(() => {});
  assert.equal(
    await apps[0].evaluate(
      ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
    ),
    2,
  );
  const overlay = apps[0].windows().find((w) => w !== a);
  await overlay.waitForSelector("div");
  await a.click('[data-room="Lounge"]');
  await a.waitForFunction(() => mic);
  await a.click("#options");
  await a.selectOption("#mode", "Hold");
  await a.selectOption("#globalTalk", "F8");
  await a.check("#boardKeys");
  await a.fill("#gate", "38").catch(() =>
    a.evaluate(() => {
      $("gate").value = 38;
      $("gate").oninput();
    }),
  );
  await a.click("#save");
  await a.waitForFunction(
    () => prefs.globalTalk === "F8" && !mic.getAudioTracks()[0].enabled,
  );
  await b.bringToFront();
  await b.waitForTimeout(500);
  function key(down) {
    require("node:child_process").execFileSync("python3", [
      "-c",
      `import ctypes as c
x=c.CDLL('libX11.so.6')
t=c.CDLL('libXtst.so.6')
x.XOpenDisplay.restype=c.c_void_p
display=c.c_void_p(x.XOpenDisplay(None))
t.XTestFakeKeyEvent(display,x.XKeysymToKeycode(display,0xffc5),${down},1)
x.XSync(display,False)`,
    ]);
  }
  try {
    key(1);
    await a.waitForFunction(() => mic.getAudioTracks()[0].enabled);
    await overlay.getByText("You", { exact: true }).waitFor({ timeout: 12000 });
  } finally {
    key(0);
  }
  await a.waitForFunction(() => !mic.getAudioTracks()[0].enabled);
  assert(
    await apps[0].evaluate(({ globalShortcut }) =>
      globalShortcut.isRegistered("CommandOrControl+Alt+1"),
    ),
  );
  await a.click("#gaming");
  await a.click("#overlay");
  assert.equal(await a.evaluate(() => prefs.gate), 38);
  await a.evaluate(() => {
    window.effectsPlayed = 0;
    const orig = effect;
    effect = (...args) => {
      window.effectsPlayed++;
      orig(...args);
    };
  });
  await b.bringToFront();
  require("node:child_process").execFileSync("python3", [
    "-c",
    `import ctypes as c
x=c.CDLL('libX11.so.6')
t=c.CDLL('libXtst.so.6')
x.XOpenDisplay.restype=c.c_void_p
display=c.c_void_p(x.XOpenDisplay(None))
for k in (37,64,10):t.XTestFakeKeyEvent(display,k,1,1)
for k in (10,64,37):t.XTestFakeKeyEvent(display,k,0,1)
x.XSync(display,False)`,
  ]);
  await a.waitForFunction(() => window.effectsPlayed === 1, null, {
    timeout: 8000,
  });
  console.log(
    "Overlay window, voice settings, global talk hold/release and sound shortcut registration passed",
  );
  await a.click("#gaming");
  await a.click("#camera");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await b.click(".pip");
  await b.waitForFunction(() => !!document.pictureInPictureElement);
  await b.evaluate(() => document.exitPictureInPicture());
  await a.click("#share");
  await a.locator(".grid button").first().click();
  await a.selectOption("#fps", "15");
  await a.selectOption("#size", "720");
  await a.click("#begin");
  await b.click("#live button");
  await b.waitForFunction(
    () =>
      [...document.querySelectorAll("video")].filter((v) => v.videoWidth > 0)
        .length === 2,
  );
  console.log("Remote webcam, PiP and simultaneous screen playback passed");
  async function askFor(mode) {
    await a.click("#gaming");
    await a.click("#ask" + mode);
    await b.waitForSelector("#allowRecording");
    assert(await a.evaluate(() => !request.live && !request.buffers.length));
  }
  await askFor("Record");
  await b.click("#denyRecording");
  await a.waitForFunction(() => !request);
  await askFor("Record");
  await b.click("#allowRecording");
  await a.waitForSelector("#saveRecording");
  await b.click("#denyRecording");
  await a.waitForFunction(() => !request);
  console.log("Consent rejection and withdrawal passed");
  for (const [mode, button] of [
    ["Record", "saveRecording"],
    ["Replay", "saveReplay"],
  ]) {
    await askFor(mode);
    await b.click("#allowRecording");
    await a.waitForSelector("#" + button);
    await a.waitForTimeout(mode === "Replay" ? 16200 : 2400);
    if (mode === "Replay") {
      const { recorders, seconds } = await a.evaluate(() => ({
        recorders: request.buffers.length,
        seconds: request.buffers[0].ring.seconds,
      }));
      assert.equal(recorders, 1);
      assert(seconds > 12 && seconds < 19, "Buffered " + seconds);
    }
    await a.click("#" + button);
    if (mode === "Replay") {
      await a.click("#clipDisk");
      assert(await a.evaluate(() => request.live));
    }
    await a.waitForFunction(
      (mode) => $("toast").textContent.includes("Sugar-" + mode + "-"),
      mode,
      { timeout: 35000 },
    );
    const file = (await a.innerText("#toast")).replace("Saved to ", "");
    const codec = require("node:child_process")
      .execFileSync("ffprobe", [
        "-v",
        "error",
        "-select_streams",
        "v",
        "-show_entries",
        "stream=codec_name",
        file,
      ])
      .toString();
    assert(codec.includes("vp8"));
    if (mode === "Replay") {
      const seconds = Number(
        require("node:child_process").execFileSync("ffprobe", [
          ..."-v error -show_entries format=duration -of csv=p=0".split(" "),
          file,
        ]),
      );
      assert(seconds > 12 && seconds < 20, "Saved " + seconds);
    }
    console.log(mode, "file verified", file);
  }
  const guest = await open(3);
  await guest.click("#join");
  await guest.fill("#url", invite);
  await guest.click("#start");
  await guest.waitForSelector("#room");
  await a.waitForFunction(() => !request);
  await b.waitForFunction(() => !permission);
  console.log("New participant cancelled replay");
  await a.click("#share");
  await a.click("#gaming");
  await a.click("#camera");
  await b.waitForFunction(() => !document.querySelector("video"));
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app.close();
  });

const { _electron } = require("playwright"),
  { spawn, execFileSync } = require("node:child_process"),
  assert = require("node:assert/strict");
const apps = [],
  tones = [];
const port = process.env.PORT || "47901";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const windows = process.platform === "win32";
let audio = true;
try {
  execFileSync("pactl", ["info"], { stdio: "ignore", timeout: 3000 });
} catch {
  audio = false;
}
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
  p.on("pageerror", (e) => {
    console.log(i, e.message);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
// The viewer's process owns the game windows, so the streamer sees them as
// another app.
async function openGame(title) {
  const id = await apps[1].evaluate(
    async ({ BrowserWindow }, [file, title]) => {
      const game = new BrowserWindow({
        width: 840,
        height: 500,
        autoHideMenuBar: true,
        backgroundColor: "#123456",
      });
      await game.loadFile(file);
      if (title) game.setTitle(title);
      return game.getMediaSourceId().split(":")[1];
    },
    [process.cwd() + "/game-fixture.html", title],
  );
  // No process number: the sound has to match by name.
  if (!windows) execFileSync("xprop", ["-id", id, "-remove", "_NET_WM_PID"]);
  return id;
}
const closeGame = (id) =>
  apps[1].evaluate(({ BrowserWindow }, id) => {
    for (const w of BrowserWindow.getAllWindows())
      if (w.getMediaSourceId().split(":")[1] === id) w.destroy();
  }, id);
function tone(name, hz) {
  const child = spawn("pacat", [
    "--playback",
    "--raw",
    "--channels=2",
    "--rate=48000",
    "--client-name=" + name,
  ]);
  tones.push(child);
  child.stdin.on("error", () => {});
  const buf = Buffer.alloc(48000 * 4 * 90);
  for (let i = 0; i < buf.length; i += 2)
    buf.writeInt16LE(
      Math.floor(7000 * Math.sin(((i >> 2) * 2 * Math.PI * hz) / 48000)),
      i,
    );
  child.stdin.end(buf);
  return child.pid;
}
(async () => {
  const a = await open(1),
    b = await open(2);
  const labelIs = (text) =>
    a.waitForFunction((t) => $("goLive").textContent === t, text);
  const settled = async (text) => {
    await labelIs(text);
    await wait(600);
  };
  const live = async () => {
    await a.waitForFunction(() => display?.active && !goingLive);
    assert(await a.isHidden("#goLive"));
    assert(
      await a.evaluate(
        () =>
          activeProfile.name === "Orbit Run" &&
          activeProfile.size === 720 &&
          activeProfile.fps === 15 &&
          screenTrack().getSettings().displaySurface === "window" &&
          !gameTimer,
      ),
    );
  };
  await a.evaluate(() => {
    Object.assign(prefs, { size: 720, fps: 15, encoder: "webrtc" });
    remember();
  });
  await a.fill("#title", "Test room");
  await a.fill("#port", port);
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  await b.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );

  assert.equal(await a.innerText("#goLive"), "Go Live");
  await a.click("#goLive");
  await a.waitForSelector("button[data-source]");
  assert(
    await a.evaluate(
      () =>
        document.querySelector("#content .tabs .selected").textContent ===
          "Games & windows" && !display,
    ),
  );
  await a.click("#close");
  console.log("Without a game, Go Live opens the window picker");

  let game = await openGame();
  await a.bringToFront();
  await labelIs("Go Live · Orbit Run");
  assert(await a.evaluate(() => !display && !activeProfile));
  await a.evaluate(() => {
    gamesChanged = performance.now();
    $("goLive").click();
  });
  assert(await a.isVisible(".gameChoice"));
  assert(await a.evaluate(() => !display && !goingLive));
  await a.click("#close");
  console.log("A label that just changed asks before sharing");

  await wait(600);
  await a.hover("#goLive");
  assert.match(
    await a.getAttribute("#goLive", "title"),
    /Orbit Run window and its own sound/,
  );
  await a.screenshot({ path: "golive-detected.png" });
  const gamePid = audio && tone("Orbit Run", 440);
  if (audio) {
    tone("Other App", 880);
    await wait(700);
  }
  await a.click("#goLive");
  await live();
  if (audio) {
    // Only the game's 440 Hz tone may reach the stream.
    const [own, other] = await a.evaluate(async () => {
      const ac = new AudioContext(),
        n = ac.createAnalyser();
      n.fftSize = 8192;
      n.smoothingTimeConstant = 0;
      ac.createMediaStreamSource(display).connect(n);
      const bins = new Float32Array(n.frequencyBinCount);
      const at = (hz) => {
        const i = Math.round((hz * n.fftSize) / ac.sampleRate);
        return Math.max(...bins.slice(i - 2, i + 3));
      };
      let best = [-Infinity, 0];
      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 100));
        n.getFloatFrequencyData(bins);
        if (at(440) > best[0]) best = [at(440), at(880)];
      }
      ac.close();
      return best;
    });
    console.log("Game tone and other app, dB:", own, other);
    assert(own > -50 && other < own - 30);
  } else if (!windows) {
    // Windows captures a game's sound without PulseAudio, if it has a device.
    assert.equal(await a.evaluate(() => display.getAudioTracks().length), 0);
    assert.match(await a.innerText("#toast"), /video only/);
  }
  await b.click("#live button");
  await b.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  await a.click("#share");
  await b.waitForSelector("#streams", { state: "hidden" });
  await settled("Go Live · Orbit Run");
  assert(await a.evaluate(() => !display && !appAudio && gameTimer));
  console.log("One click went live, the viewer saw it, and Stop cleaned up");

  if (audio) {
    // By process: the title no longer matches the app, only its number does.
    execFileSync("xprop", [
      ..."-f _NET_WM_PID 32c -set _NET_WM_PID".split(" "),
      String(gamePid),
      "-id",
      game,
    ]);
    await a.click("#goLive");
    await live();
    assert(await a.evaluate(() => display.getAudioTracks().length === 1));
    await a.click("#share");
    await settled("Go Live · Orbit Run");
    console.log("Game sound matched by process");
    // The sound helper refuses: video still goes live.
    await apps[0].evaluate(({ ipcMain }) => {
      ipcMain.removeHandler("appSound");
      ipcMain.handle("appSound", (_, id) => {
        if (id) throw Error("Unavailable");
      });
    });
    await a.click("#goLive");
    await live();
    assert(await a.evaluate(() => !display.getAudioTracks().length));
    assert.match(await a.innerText("#toast"), /video only/);
    await a.click("#share");
    await settled("Go Live · Orbit Run");
    console.log("Failed game sound fell back to video only");
  }

  await a.click("#options");
  await a.click(".tabs button:has-text('Screen sharing')");
  assert(await a.isChecked("#goLiveAudio"));
  await a.uncheck("#goLiveAudio");
  await a.click("#save");
  await a.waitForFunction(() => !prefs.goLiveAudio);
  await a.hover("#share");
  await a.hover("#goLive");
  assert.match(
    await a.getAttribute("#goLive", "title"),
    /Orbit Run window without sound/,
  );
  await a.click("#goLive");
  await live();
  assert(await a.evaluate(() => !display.getAudioTracks().length));
  await a.click("#share");
  await settled("Go Live · Orbit Run");
  console.log("Sound setting respected");

  // Keep the stale label, as if the game closed a moment ago.
  await a.evaluate(() => {
    window.realFind = findGames;
    findGames = async () => {};
  });
  await closeGame(game);
  await a.click("#goLive");
  await a.waitForFunction(() =>
    $("toast").textContent.startsWith("Orbit Run is no longer open"),
  );
  assert(await a.evaluate(() => !display));
  await a.evaluate(() => {
    findGames = window.realFind;
  });
  await labelIs("Go Live");
  console.log("A closed game is reported and the button updates");

  game = await openGame();
  const second = await openGame("Terraria: Dig Peon, Dig!");
  await a.bringToFront();
  await a.evaluate(() => findGames());
  await settled("Go Live · 2 games");
  await a.click("#goLive");
  assert.equal(await a.locator(".gameChoice").count(), 2);
  await a.screenshot({ path: "golive-choose.png" });
  await a.click(".gameChoice:has-text('Orbit Run')");
  await live();
  await a.click("#share");
  await closeGame(game);
  await closeGame(second);
  // The regular poll notices, without focusing the window.
  await labelIs("Go Live");
  await a.click("#exit");
  await a.click("button:has-text('Stop server')");
  await a.waitForSelector("#home");
  assert(await a.evaluate(() => !gameTimer && !liveGames.length));
  console.log("Chooser, game exit and leaving the room passed");
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    for (const app of apps)
      console.log(
        (await (await app.firstWindow()).innerText("body")).slice(-450),
      );
  })
  .finally(async () => {
    tones.forEach((t) => t.kill());
    for (const app of apps) await app.close();
  });

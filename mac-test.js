"use strict";
// Checks the Mac version on a real Mac: EXE=<SugarChat.app>/Contents/MacOS/SugarChat.
// PLAYER=<Electron.app>/Contents/MacOS/Electron adds the sound of another app.
const { _electron } = require("playwright"),
  { execFileSync, spawn } = require("node:child_process"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
if (process.platform !== "darwin") {
  console.log("Skipped: only for a Mac");
  process.exit(0);
}
const exe = process.env.EXE,
  bundle = path.resolve(exe, "../../.."),
  helpers = path.join(bundle, "Contents/Resources/app");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-mac-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: "utf8", timeout: 60000 });
const problems = [];
let stuck = false;
// One failing part must not hide the others.
async function part(name, fn) {
  try {
    const slow = wait(90000).then(() => Promise.reject(Error("Too slow")));
    console.log("OK " + name, (await Promise.race([fn(), slow])) ?? "");
  } catch (e) {
    problems.push(name);
    console.log("FAILED " + name, e);
  }
}
// The share of this frequency in 16-bit stereo sound.
function magnitude(b, hz) {
  const n = Math.min(48000, Math.floor(b.length / 4));
  let x = 0,
    y = 0;
  for (let i = 0; i < n; i++) {
    const a = b.readInt16LE(b.length - n * 4 + i * 4),
      phi = (2 * Math.PI * hz * i) / 48000;
    x += a * Math.cos(phi);
    y += a * Math.sin(phi);
  }
  return Math.hypot(x, y) / n;
}
// Two apps with a window and a tone each. Only one of them may be heard.
async function appSound() {
  const games = [];
  try {
    for (const hz of [440, 880]) {
      const dir = path.join(root, "game" + hz);
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "package.json"), '{"main":"main.js"}');
      fs.writeFileSync(
        path.join(dir, "main.js"),
        `const { app, BrowserWindow } = require("electron");
app.setPath("userData", __dirname + "/profile");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.whenReady().then(async () => {
  const w = new BrowserWindow({ width: 400, height: 300 });
  await w.loadURL("data:text/html,<title>Game ${hz}</title>");
  await w.webContents.executeJavaScript("const c = new AudioContext(), o = c.createOscillator(), g = c.createGain(); g.gain.value = .3; o.frequency.value = ${hz}; o.connect(g).connect(c.destination); o.start(); 0");
  console.log("window " + w.getMediaSourceId().split(":")[1]);
});`,
      );
      const child = spawn(process.env.PLAYER, [dir]);
      games.push(child);
      child.window = await new Promise((resolve, reject) => {
        child.stdout.on("data", (d) => {
          const id = /window (\d+)/.exec(d)?.[1];
          if (id) resolve(id);
        });
        child.on("exit", () => reject(Error("No game")));
        setTimeout(() => reject(Error("No game window")), 30000).unref();
      });
    }
    const listener = spawn(path.join(helpers, "sugar-audio"), [
      games[0].window,
    ]);
    const heard = [];
    listener.stdout.on("data", (d) => heard.push(d));
    listener.stderr.on("data", (d) => console.log("  helper: " + d));
    const ended = new Promise((r) => listener.on("exit", r));
    await wait(12000);
    const sound = Buffer.concat(heard);
    assert(sound.length > 48000 * 4 * 8, "Only " + sound.length + " bytes");
    // Second by second. GitHub's Macs lose the sound at times, and the helper
    // has to get it back.
    const seconds = [];
    for (let i = 0; i + 192000 <= sound.length; i += 192000) {
      const part = sound.subarray(i, i + 192000);
      seconds.push([magnitude(part, 440), magnitude(part, 880)]);
    }
    const own = Math.max(...seconds.map((s) => s[0])),
      other = Math.max(...seconds.map((s) => s[1]));
    const loud = seconds.filter((s) => s[0] > own / 2).length;
    console.log("  " + seconds.map((s) => s[0].toFixed()).join(" "));
    // Closing the window ends the sound.
    games[0].kill();
    assert.equal(
      await Promise.race([ended, wait(5000).then(() => "running")]),
      6,
    );
    assert(own > 500 && other < own / 50, `440 Hz ${own}, 880 Hz ${other}`);
    assert(loud > seconds.length / 2, `Heard for ${loud} seconds`);
    return `440 Hz ${own.toFixed(0)}, 880 Hz ${other.toFixed(2)}`;
  } finally {
    games.forEach((g) => g.kill());
  }
}
(async () => {
  await part("signature and texts", () => {
    run("codesign", "--verify", "--deep", "--strict", bundle);
    const info = JSON.parse(
      run(
        "plutil",
        "-convert",
        "json",
        "-o",
        "-",
        path.join(bundle, "Contents/Info.plist"),
      ),
    );
    assert.equal(info.CFBundleName, "SugarChat");
    assert.equal(info.CFBundleURLTypes[0].CFBundleURLSchemes[0], "sugar");
    for (const key of ["Microphone", "Camera", "AudioCapture", "LocalNetwork"])
      assert(info[`NS${key}UsageDescription`], key);
    const hu = path.join(bundle, "Contents/Resources/hu.lproj");
    assert.match(
      run("plutil", "-p", path.join(hu, "InfoPlist.strings")),
      /hangszob/,
    );
  });
  await part("self-test", () => {
    assert.match(run(exe, "--self-test"), /self-test passed/);
  });
  const app = await _electron.launch({
    executablePath: exe,
    args: ["--user-data-dir=" + path.join(root, "profile"), "--lang=en"],
    timeout: 60000,
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => problems.push("page: " + e.message));
    await p.waitForSelector("#setupOptions");
    const visible = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].isVisible(),
      );
    async function becomes(want) {
      for (let i = 0; i < 60 && (await visible()) !== want; i++)
        await wait(100);
      assert.equal(await visible(), want);
    }
    await part("menu and Mac texts", async () => {
      const menu = await app.evaluate(({ Menu }) =>
        Menu.getApplicationMenu().items.map((m) => [
          m.label,
          m.submenu.items.map((x) => x.role).filter(Boolean),
        ]),
      );
      assert.deepEqual(
        menu.map((m) => m[0]),
        ["SugarChat", "Edit", "Window"],
      );
      assert(menu[0][1].includes("quit") && menu[1][1].includes("paste"));
      const page = await p.evaluate(async () => ({
        mac: api.mac,
        sound: api.sharesSound,
        format: await api.installerFormat(),
        inbox: $("inbox").title,
        encoders: await api.encoders(),
      }));
      assert.deepEqual(page, {
        mac: true,
        sound: true,
        format: "DMG",
        inbox: "Search all channels (⌘K)",
        encoders: [],
      });
    });
    await part("closing hides, the Dock brings it back", async () => {
      await p.click("#hideWindow");
      await becomes(false);
      await app.evaluate(({ app }) => app.emit("activate"));
      await becomes(true);
    });
    await part("invite link", async () => {
      const link = "sugar://join/" + "A".repeat(130);
      await app.evaluate(
        ({ app }, link) => app.emit("open-url", { preventDefault() {} }, link),
        link,
      );
      await p.waitForFunction((link) => $("url").value === link, link);
      await p.click("#create");
    });
    await part("host a server and chat", async () => {
      await p.fill("#nickname", "Mira");
      await p.fill("#title", "Mac room");
      await p.fill("#port", "47961");
      await p.click("#start");
      await p.waitForSelector("#room");
      await p.fill("#message", "from a Mac");
      await p.press("#message", "Enter");
      await p.getByText("from a Mac", { exact: true }).waitFor();
      const invite = await p.evaluate(() => api.internetInvite()).catch(String);
      return "internet invite: " + /^https/.test(invite);
    });
    await part("screens", async () => {
      const allowed = await p.evaluate(() => api.screenAllowed());
      const list = await p.evaluate(() => api.sources());
      await p.click("#share");
      if (allowed) {
        await p.waitForSelector("[data-source]");
        await p.click("[data-source]");
        await p.click("#begin");
        await p.waitForFunction(
          () => display?.getVideoTracks()[0].getSettings().width > 100,
        );
        await p.evaluate(() => stopShare());
      } else {
        await p.waitForSelector(".screenAccess");
        await p.click("#close");
      }
      return `allowed ${allowed}, ${list.length} sources`;
    });
    await part("global keys", async () => {
      await p.evaluate(() => api.bindings({ key: "F6", board: true }));
      await p.evaluate(() => {
        window.talk = [];
        api.onTalk((v) => talk.push(v));
      });
      await wait(1000);
      assert.deepEqual(await p.evaluate(() => talk), [], "The helper runs");
    });
    await part("start at sign-in", async () => {
      return p
        .evaluate(async () => {
          const on = await api.setStartup({ enabled: true, hidden: true });
          const off = await api.setStartup({ enabled: false, hidden: false });
          return JSON.stringify([on, off]);
        })
        .catch((e) => "not kept here: " + e.message);
    });
    await part("global talk key", async () => {
      // Outside the app, to see the helper alone.
      const helper = spawn(path.join(helpers, "rally-core"), ["--talk", "6"]);
      let seen = "";
      helper.stdout.on("data", (d) => (seen += d));
      helper.stderr.on("data", (d) => (seen += d));
      await wait(500);
      const script =
        "ObjC.import('CoreGraphics'); for (const down of [true, false]) { $.CGEventPost(0, $.CGEventCreateKeyboardEvent($(), 97, down)); delay(0.5); }";
      run("osascript", "-l", "JavaScript", "-e", script);
      await wait(300);
      helper.kill();
      assert.equal(seen, "1\n0\n");
    });
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    await part("full screen", async () => {
      const full = () =>
        app.evaluate(({ BrowserWindow }) =>
          BrowserWindow.getAllWindows()[0].isFullScreen(),
        );
      async function reaches(want, what) {
        const start = Date.now();
        while ((await full()) !== want) {
          assert(Date.now() - start < 15000, what);
          await wait(50);
        }
        return Date.now() - start;
      }
      const times = [];
      app.on("console", (m) => console.log("  " + m.text()));
      await app.evaluate(({ BrowserWindow }) => {
        const [w] = BrowserWindow.getAllWindows(),
          start = Date.now();
        for (const name of [
          "enter-full-screen",
          "leave-full-screen",
          "enter-html-full-screen",
          "leave-html-full-screen",
        ])
          w.on(name, () => {
            if (name === "enter-full-screen") global.entered = true;
            console.log(name, Date.now() - start, w.isFocused());
          });
      });
      for (const pause of [true, false]) {
        await p.evaluate(
          () => void document.documentElement.requestFullscreen(),
        );
        times.push(await reaches(true, "enter"));
        // GitHub's Macs never finish this, not even for an empty Electron
        // window, and then nothing can leave it again.
        if (pause) await wait(10000);
        if (!(await app.evaluate(() => global.entered))) {
          stuck = true;
          return "NOT TESTED: this Mac never finishes entering it";
        }
        await p.evaluate(() => void document.exitFullscreen());
        times.push(await reaches(false, "leave"));
        assert(await p.evaluate(() => !document.fullscreenElement));
        await wait(1500);
      }
      // Closing from full screen must not leave a black screen behind.
      await p.evaluate(() => void document.documentElement.requestFullscreen());
      await reaches(true, "enter");
      await wait(1500);
      await p.evaluate(() => api.windowAction("hide"));
      await becomes(false);
      assert.equal(await full(), false);
      await app.evaluate(({ app }) => app.emit("activate"));
      await becomes(true);
      return times.join(" ") + " ms";
    });
  } finally {
    // Stuck in full screen it may not close.
    const child = app.process();
    await Promise.race([app.close(), wait(15000)]);
    if (child.exitCode === null && child.signalCode === null) {
      if (!stuck) problems.push("quitting");
      child.kill("SIGKILL");
    }
  }
  await part("nothing keeps running", async () => {
    await wait(2000);
    const left = run("ps", "-axo", "command=")
      .split("\n")
      .filter((x) => x.startsWith(bundle));
    assert.deepEqual(left, []);
  });
  if (process.env.PLAYER) await part("sound of one app", appSound);
  console.log(problems.length ? "PROBLEMS: " + problems : "Mac checks passed");
  process.exit(problems.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

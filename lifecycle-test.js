"use strict";
// Kills Sugar's processes for real and checks that people get back to the room.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  { spawnSync, spawn } = require("node:child_process"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { autostart, openedHidden, entry, parse } = require("./app/autostart");
const { counter } = require("./app/lifecycle");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-lifecycle-"));
const running = new Set();
const args = (name, extra) => [
  ...(process.env.EXE ? [] : ["app"]),
  "--no-sandbox",
  "--use-fake-device-for-media-stream",
  "--use-fake-ui-for-media-stream",
  "--user-data-dir=" + path.join(root, name),
  ...extra,
];
const exe = process.env.EXE || path.resolve("linux/electron");
async function open(name, { extra = [], env = {} } = {}) {
  const app = await _electron.launch({
    executablePath: exe,
    args: args(name, extra),
    env: { ...process.env, XDG_CONFIG_HOME: path.join(root, "config"), ...env },
    timeout: 40000,
  });
  running.add(app);
  app.on("close", () => running.delete(app));
  await app.firstWindow();
  // Playwright cannot follow a page through a crash, so ask the main process.
  const js = (code) =>
    app.evaluate(
      ({ BrowserWindow }, code) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().endsWith("index.html"))
          .webContents.executeJavaScript(code),
      code,
    );
  async function until(code, label = code, ms = 30000) {
    const end = Date.now() + ms;
    let last;
    while (Date.now() < end) {
      // A crashed page never answers.
      last = await Promise.race([
        js(code).catch((e) => e.message),
        wait(3000).then(() => "no answer"),
      ]);
      if (last === true) return;
      await wait(150);
    }
    const seen = await js(
      "JSON.stringify([$('toast').textContent, $('modal').textContent, $('start').disabled, $('room').hidden])",
    ).catch((e) => e.message);
    const files = ["session.json", "crash-log.json"].map((f) =>
      JSON.stringify(read(path.join(root, name, f))),
    );
    throw Error(
      [name + " timed out: " + label + " (" + last + ")", seen, ...files].join(
        "\n",
      ),
    );
  }
  await until("document.readyState === 'complete'");
  await app.evaluate(({ dialog }) => {
    globalThis.asked = [];
    globalThis.answer = 0;
    dialog.showMessageBox = async (...a) => {
      asked.push(a.at(-1).message);
      return { response: answer };
    };
  });
  const profile = path.join(root, name);
  return {
    app,
    js,
    until,
    profile,
    // Windows starts Sugar through a shell, so ask Sugar itself.
    pid: await app.evaluate(() => process.pid),
    asked: () => app.evaluate(() => asked),
    log: () => read(path.join(profile, "crash-log.json")) || [],
    marker: () => read(path.join(profile, "session.json")),
    // Notices leave the screen again, so watch what they said.
    watch: () =>
      js(
        "window.said = []; new MutationObserver(() => said.push($('toast').textContent)).observe($('toast'), { childList: true }); true",
      ),
    async crash() {
      const pid = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()
          .find((w) => w.webContents.getURL().endsWith("index.html"))
          .webContents.getOSProcessId(),
      );
      await js("window.old = true");
      process.kill(pid, "SIGKILL");
      await until("typeof api === 'object' && !window.old", "a new page");
    },
  };
}
const read = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
};
const windows = process.platform === "win32";
const children = (pid, name) =>
  windows
    ? spawnSync(
        "powershell",
        [
          "-NoProfile",
          "-Command",
          `(Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid} AND Name='${name}.exe'").ProcessId`,
        ],
        { encoding: "utf8" },
      )
        .stdout.split(/\s+/)
        .filter(Boolean)
        .map(Number)
    : spawnSync("ps", ["-o", "pid=,comm=", "--ppid", String(pid)], {
        encoding: "utf8",
      })
        .stdout.split("\n")
        .map((l) => l.trim().split(/\s+/))
        .filter((x) => x[1] === name)
        .map((x) => Number(x[0]));
const gone = async (pid) => {
  for (let i = 0; i < 100; i++) {
    try {
      process.kill(pid, 0);
    } catch {
      return;
    }
    await wait(100);
  }
  throw Error("Process still running " + pid);
};
const quit = async (x) => {
  const closed = new Promise((r) => x.app.on("close", r));
  await x.app
    .evaluate(({ app }) => setTimeout(() => app.quit()))
    .catch(() => {});
  await closed;
};
const type = (x, text) =>
  x.js(
    `$("message").value = ${JSON.stringify(text)}; $("message").dispatchEvent(new Event("input", { bubbles: true })); true`,
  );
const inRoom = "!!me && !$('room').hidden && users.length > 0";
const both = "users.length === 2";

function unit() {
  // Desktop entries: awkward paths must reach the program unchanged.
  const odd = ['/opt/a b/$x`"\\%f/electron', "/home/é/app"];
  const text = entry(odd, true);
  const parsed = parse(text);
  assert.equal(parsed.enabled && parsed.hidden, true);
  assert.equal(parsed.program, odd[0]);
  const exec = /^Exec=(.*)$/m
    .exec(text)[1]
    .replace(/\\\\/g, "\\")
    .replace(/%%/g, "%");
  assert.deepEqual(
    [...exec.matchAll(/"((?:\\.|[^"\\])*)"/g)].map((m) =>
      m[1].replace(/\\(.)/g, "$1"),
    ),
    odd,
  );
  assert.throws(() => entry(["/a\nExec=evil"], false));
  assert.equal(
    parse(text.replace("enabled=true", "enabled=false")).enabled,
    false,
  );
  assert.equal(parse(text + "Hidden=true\n").enabled, false);

  // Windows, with a stand-in for the registry.
  let items = [],
    entries = [];
  const calls = [];
  const app = {
    getAppPath: () => "C:\\dev\\app",
    getLoginItemSettings: (o) => (calls.push(o), { launchItems: items }),
    setLoginItemSettings(o) {
      calls.push(o);
      items = o.openAtLogin
        ? [{ name: o.name, args: [], scope: "user", enabled: o.enabled }]
        : [];
      entries = o.openAtLogin ? [o.path, ...o.args] : [];
    },
  };
  const exe = "C:\\Users\\A B\\Sugar\\-Sugar-.exe";
  const win = autostart({
    app,
    platform: "win32",
    proc: { execPath: exe },
    readEntry: () => "    Sugar    REG_SZ    " + entries.join(" ") + "\r\n\r\n",
  });
  assert.deepEqual(win.get(), { enabled: false, hidden: false });
  assert.deepEqual(win.set({ enabled: true, hidden: true }), {
    enabled: true,
    hidden: true,
  });
  assert(calls.every((c) => c.path === '"' + exe + '"'));
  assert.equal(entries.at(-1), "--hidden");
  items[0].enabled = false; // Switched off in Task Manager.
  assert.equal(win.get().enabled, false);
  win.set({ enabled: false });
  assert.equal(items.length, 0);
  app.setLoginItemSettings = () => {};
  assert.throws(() => win.set({ enabled: true }), /did not keep/);

  // A Mac, with a stand-in for its list of apps that start at sign-in.
  const folder = fs.mkdtempSync(path.join(root, "mac-"));
  let login = "not-registered";
  const book = {
    getPath: () => folder,
    getLoginItemSettings: () => ({ status: login, wasOpenedAtLogin: true }),
    setLoginItemSettings: (o) =>
      (login = o.openAtLogin ? "enabled" : "not-registered"),
  };
  const mac = autostart({ app: book, platform: "darwin" });
  assert.deepEqual(mac.get(), { enabled: false, hidden: false });
  assert.deepEqual(mac.set({ enabled: true, hidden: true }), {
    enabled: true,
    hidden: true,
  });
  assert(openedHidden(book, "darwin") && !openedHidden(book, "linux"));
  assert.equal(mac.set({ enabled: true, hidden: false }).hidden, false);
  assert(!openedHidden(book, "darwin"));
  mac.set({ enabled: false });
  // The person still has to allow it in the system settings.
  book.setLoginItemSettings = () => (login = "requires-approval");
  assert.throws(() => mac.set({ enabled: true }), /did not keep/);

  let now = 0;
  const hit = counter(3, 1000, () => now);
  assert.deepEqual([hit(), hit()], [false, false]);
  now = 999;
  assert.equal(hit(), true);
  now = 5000;
  assert.equal(hit(), false);
  console.log("Startup entries, fake Windows registry and limits passed");
}

async function rooms() {
  const a = await open("a"),
    b = await open("b");
  assert.equal(a.marker().room, null);
  await a.js(
    "mode(false); $('nickname').value='Mira'; $('port').value=47971; $('title').value='Night Shift'; creation = { password: 'guest-pass-1', passphrase: 'history-secret-1' }; $('start').click(); true",
  );
  await a.until(inRoom);
  const link = await a.js("host.invite.replace(/\\/\\/[^:]+/, '//127.0.0.1')");
  await b.js(
    `mode(true); $('nickname').value='Nova'; $('url').value=${JSON.stringify(link)}; $('joinPassword').value='guest-pass-1'; $('start').click(); true`,
  );
  await a.until(both);
  await b.until(both);
  const ids = [await a.js("me"), await b.js("me")];
  assert.equal(a.marker().room.title, "Night Shift");
  // Nothing secret is on disk without a keyring. Windows always has one.
  const kept = b.marker().room;
  assert.equal(kept.title, "Night Shift");
  if (windows)
    assert(!Buffer.from(kept.secret, "base64").includes("guest-pass"));
  else assert.deepEqual(kept, { title: "Night Shift" });

  // A guest's window dies with voice on and text half written.
  await b.js("select('gaming'); true");
  await type(b, "half a line");
  await b.js("select('general'); true");
  await type(b, "and another");
  await wait(500);
  await b.js("joinVoice().then(() => true)");
  await b.until("!!mic");
  // Sugar is behind another window, on a desktop that refuses notifications.
  await b.app.evaluate(({ BrowserWindow, Notification }) => {
    BrowserWindow.getAllWindows()[0].isFocused = () => false;
    Notification.isSupported = () => {
      throw Error("Refused");
    };
  });
  await b.crash();
  await b.until(inRoom, "guest is back");
  await b.until("$('message').value === 'and another'", "open draft");
  assert.equal(await b.js("drafts.get('gaming')"), "half a line");
  assert.equal(await b.js("me"), ids[1]);
  assert.equal(await b.js("!!mic || !!display || !!camera"), false);
  assert.match(
    await b.js("$('toast').textContent"),
    /window had to restart.*off\.$/,
  );
  await a.until(both);
  await b.js("$('compose').requestSubmit(); true");
  await a.until(
    "posts.some((p) => p.text === 'and another')",
    "guest can post",
  );
  console.log("Guest window crash passed");

  // The host's window dies. The server and the guest carry on.
  const [core] = children(a.pid, "rally-core");
  await b.js(
    "window.mark = me; window.drops = 0; api.listen((m) => { if (m.type === 'closed') drops++; }); true",
  );
  await type(a, "host draft");
  await wait(500);
  await a.crash();
  await a.until(inRoom, "host is back");
  await a.until(both);
  assert.equal(await a.js("!!host && host.invite.length > 100"), true);
  assert.equal(await a.js("$('message').value"), "host draft");
  assert.equal(await a.js("me"), ids[0]);
  assert.deepEqual(children(a.pid, "rally-core"), [core]);
  assert.equal(await b.js("drops"), 0);
  await a.js("api.directInvite({ address: '127.0.0.1' })");
  console.log("Host window crash passed, guest never dropped");

  // The room server dies. An encrypted room comes back without asking.
  await type(a, "still here");
  await a.watch();
  process.kill(core, "SIGKILL");
  await gone(core);
  await a.until("said.some((t) => /room had to restart/.test(t))", "host told");
  await a.until(inRoom);
  const [second] = children(a.pid, "rally-core");
  assert(second && second !== core);
  assert.equal(await a.js("$('message').value"), "still here");
  await a.until(both, "guest came back by itself", 60000);
  await b.until(inRoom);
  assert(await b.js("posts.some((p) => p.text === 'and another')"));
  await a.js("$('compose').requestSubmit(); true");
  await b.until("posts.some((p) => p.text === 'still here')");
  console.log("Room server crash passed");

  // It gives up after repeated failures instead of restarting forever.
  let next = second;
  for (let i = 0; i < 2; i++) {
    process.kill(next, "SIGKILL");
    await gone(next);
    if (i) break;
    await a.until(inRoom, "second restart");
    for (let n = 0; n < 50 && !(next = children(a.pid, "rally-core")[0]); n++)
      await wait(100);
    await a.until("!!me && users.length > 0");
  }
  await a.until(
    "$('room').hidden && /several times/.test($('toast').textContent)",
  );
  await wait(1500);
  assert.deepEqual(children(a.pid, "rally-core"), []);
  assert.equal(a.marker().room, null);
  console.log("Repeated room server crashes passed");

  const kinds = a.log().map((x) => x.kind);
  assert.deepEqual(kinds, ["renderer", "host", "host", "host"]);
  for (const x of a.log())
    assert.deepEqual(Object.keys(x), [
      "time",
      "kind",
      "reason",
      "code",
      "version",
    ]);
  const written = fs
    .readdirSync(a.profile)
    .filter((f) => f.endsWith(".json"))
    .map((f) => fs.readFileSync(path.join(a.profile, f), "utf8"))
    .join();
  for (const secret of ["history-secret", "guest-pass", "host draft"])
    assert(!written.includes(secret), secret);
  assert(!JSON.stringify(b.log()).includes("Night"));
  await quit(b);
  await quit(a);
  assert.equal(b.marker(), null);
  assert.equal(a.marker(), null);
}

async function power() {
  // The whole app is killed while it hosts, and while it is a guest.
  let a = await open("a"),
    b = await open("b");
  assert.equal(await a.js("$('modal').open"), false);
  await a.js(
    "$('nickname').value='Mira'; $('port').value=47972; $('title').value='Raid <b>1</b>'; $('start').click(); true",
  );
  await a.until(inRoom);
  const link = await a.js("host.invite.replace(/\\/\\/[^:]+/, '//127.0.0.1')");
  await b.js(
    `mode(true); $('nickname').value='Nova'; $('url').value=${JSON.stringify(link)}; $('start').click(); true`,
  );
  await a.until(both);
  const [core] = children(a.pid, "rally-core");
  process.kill(a.pid, "SIGKILL");
  await gone(a.pid);
  await gone(core);
  a = await open("a");
  await a.until("$('modal').open && !!$('reopen')");
  assert.match(
    await a.js("$('content').textContent"),
    /Reopen Raid <b>1<\/b>\?/,
  );
  assert.equal(a.log().at(-1).kind, "main");
  await a.js("$('reopen').click(); true");
  await a.until(both, "guest finds the reopened room", 70000);

  process.kill(b.pid, "SIGKILL");
  await gone(b.pid);
  b = await open("b");
  await b.until("$('modal').open");
  // Without a keyring only the name was kept.
  assert.match(
    await b.js("$('content').textContent"),
    windows
      ? /Reopen Raid <b>1<\/b>\?/
      : /You were in Raid <b>1<\/b>\. Paste its invite/,
  );
  await quit(b);
  b = await open("b");
  assert.equal(await b.js("$('modal').open"), false);

  // With a keyring the invite is encrypted and Reopen joins again.
  await b.app.evaluate(({ safeStorage }) => {
    safeStorage.isEncryptionAvailable = () => true;
    safeStorage.getSelectedStorageBackend = () => "gnome_libsecret";
    safeStorage.encryptString = (s) =>
      Buffer.from(Buffer.from(s).map((x) => x ^ 90));
  });
  await b.js(
    `mode(true); $('url').value=${JSON.stringify(link)}; $('start').click(); true`,
  );
  await b.until(inRoom);
  const { secret } = b.marker().room;
  assert.match(
    Buffer.from(Buffer.from(secret, "base64").map((x) => x ^ 90)).toString(),
    /sugar:\/\/127/,
  );
  assert(!JSON.stringify(b.marker()).includes("sugar://"));
  await b.js("leave(); true");
  for (let i = 0; b.marker().room && i < 50; i++) await wait(100);
  assert.equal(b.marker().room, null);
  // Signing out of the computer is not a crash. Windows has no such signal.
  if (windows) await quit(b);
  else {
    process.kill(b.pid, "SIGTERM");
    await gone(b.pid);
  }
  assert.equal(b.marker(), null);
  await quit(a);
  console.log("Whole app killed and reopened passed");
}

async function loops() {
  const a = await open("loop");
  await a.crash();
  await a.crash();
  assert.deepEqual(await a.asked(), []);
  await a.app.evaluate(() => (answer = 1));
  const closed = new Promise((r) => a.app.on("close", r));
  const pid = await a.app.evaluate(({ BrowserWindow, dialog }) => {
    const { showMessageBox } = dialog;
    dialog.showMessageBox = async (...x) => {
      globalThis.held = true;
      await new Promise((r) => (globalThis.release = r));
      return showMessageBox(...x);
    };
    return BrowserWindow.getAllWindows()[0].webContents.getOSProcessId();
  });
  process.kill(pid, "SIGKILL");
  await wait(2500);
  // It waits for an answer. Opening Sugar again must not restart the loop.
  assert.equal(await a.app.evaluate(() => held), true);
  await a.app.evaluate(({ app }) => app.emit("second-instance", {}, []));
  await wait(500);
  assert.equal(
    await a.app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.isCrashed(),
    ),
    true,
  );
  await a.app.evaluate(() => release()).catch(() => {});
  await closed;
  assert.equal(a.log().length, 3);
  assert.equal(a.marker(), null);
  console.log("Crash loop passed");
}

// Chromium does not report frozen pages to a debugger, so this start runs
// without Playwright and a small script inside the app plays the person.
async function hang() {
  if (process.env.EXE) return console.log("Frozen window skipped, needs -r");
  const driver = path.join(root, "driver.js"),
    profile = path.join(root, "hang");
  fs.writeFileSync(
    driver,
    "(" +
      function () {
        const { app, dialog } = require("electron");
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const say = (...x) => console.log("@", ...x);
        let answer = 0;
        dialog.showMessageBox = async (...a) => {
          say(a.at(-1).message, answer);
          return { response: answer };
        };
        app.once("browser-window-created", async (_, w) => {
          const page = w.webContents;
          const loaded = () =>
            new Promise((r) => page.once("did-finish-load", r));
          await loaded();
          page.executeJavaScript("setTimeout(() => { for (;;); }, 50); 1");
          await wait(500);
          const click = () => {
            w.focus();
            for (const type of ["mouseDown", "mouseUp"])
              page.sendInputEvent({
                type,
                x: 50,
                y: 300,
                button: "left",
                clickCount: 1,
              });
          };
          click();
          // Waiting changes nothing. Asked again, the window restarts.
          await new Promise((r) => w.once("unresponsive", r));
          await wait(1000);
          say("still open", !page.isCrashed());
          answer = 1;
          const back = loaded();
          const retry = setInterval(click, 1000);
          await back;
          clearInterval(retry);
          say("back", await page.executeJavaScript("typeof api"));
          app.quit();
        });
      }.toString() +
      ")()",
  );
  const child = spawn(exe, ["-r", driver, ...args("hang", [])], {
    env: { ...process.env, XDG_CONFIG_HOME: path.join(root, "config") },
  });
  let out = "";
  child.stdout.on("data", (d) => (out += d));
  child.stderr.resume();
  const limit = setTimeout(() => child.kill("SIGKILL"), 120000);
  await new Promise((r) => child.once("exit", r));
  clearTimeout(limit);
  const lines = out.split("\n").filter((l) => l.startsWith("@"));
  assert.deepEqual(lines, [
    "@ Sugar is not responding. 0",
    "@ still open true",
    "@ Sugar is not responding. 1",
    "@ back object",
  ]);
  assert.deepEqual(
    read(path.join(profile, "crash-log.json")).map((x) => x.kind),
    ["unresponsive"],
  );
  console.log("Frozen window passed");
}

async function graphics() {
  let a = await open("gpu");
  const { pid: main } = a;
  const gpu = () =>
    a.app
      .evaluate(
        ({ app }) => app.getAppMetrics().find((p) => p.type === "GPU")?.pid,
      )
      .catch(() => {});
  // Without a real graphics card, Chromium ends the app on the third crash.
  let last;
  for (let i = 0; i < 3; i++) {
    let pid;
    for (let n = 0; n < 100 && (!(pid = await gpu()) || pid === last); n++)
      await wait(100);
    assert(pid && pid !== last, "No graphics process " + i);
    process.kill((last = pid), "SIGKILL");
    await wait(1000);
  }
  if (running.has(a.app)) await quit(a);
  else await gone(main);
  console.log(
    "Graphics crashes seen:",
    a.log().filter((x) => x.kind === "gpu").length,
  );
  const off = () => a.js("api.startup().then((x) => x.gpuOff)");
  a = await open("gpu");
  assert.equal(await off(), true);
  await a.until("/Graphics acceleration is off/.test($('toast').textContent)");
  await quit(a);
  a = await open("gpu");
  assert.equal(await off(), true);
  assert.equal(await a.js("$('toast').textContent"), "");
  await a.js("$('setupOptions').click(); true");
  await a.until("!!$('graphicsOn')");
  if (process.env.SHOT) await shot(a, "startup.png");
  await a.js("$('graphicsOn').click(); true");
  await a.until("!$('graphicsOn')");
  await quit(a);
  a = await open("gpu");
  assert.equal(await off(), false);
  await quit(a);
  console.log("Graphics fallback passed");
}
const shot = async (x, name) => {
  await x.js(
    "[...document.querySelectorAll('#content .tabs button')].find((b) => b.textContent === 'Startup & data').click(); true",
  );
  await wait(500);
  const png = await x.app.evaluate(async ({ BrowserWindow }) =>
    (await BrowserWindow.getAllWindows()[0].webContents.capturePage())
      .toPNG()
      .toString("base64"),
  );
  fs.writeFileSync(
    path.join(process.env.SHOT, name),
    Buffer.from(png, "base64"),
  );
};

async function login() {
  if (windows) return console.log("Start at sign-in skipped on Windows");
  const config = path.join(root, "config"),
    file = path.join(config, "autostart", "sugar-chat.desktop");
  let a = await open("login");
  const settings = async (login, hidden) => {
    await a.js("$('setupOptions').click(); true");
    await a.until("$('loginStart')?.disabled === false");
    const before = await a.js(
      "[$('loginStart').checked, $('loginHidden').checked]",
    );
    await a.js(
      `for (const [id, on] of [["loginStart", ${login}], ["loginHidden", ${hidden}]]) if ($(id).checked !== on) $(id).click(); $("save").click(); true`,
    );
    return before;
  };
  assert.deepEqual(await settings(true, true), [false, false]);
  await a.until("!$('modal').open");
  const text = fs.readFileSync(file, "utf8");
  assert.match(text, /^Exec=".*" --hidden$/m);
  assert(text.includes(path.basename(exe)));
  if (spawnSync("which", ["desktop-file-validate"]).status === 0)
    assert.equal(spawnSync("desktop-file-validate", [file]).status, 0);
  // Another program switches it off. Settings must show that.
  fs.appendFileSync(file, "Hidden=true\n");
  assert.deepEqual(await settings(true, false), [false, true]);
  await a.until("!$('modal').open");
  assert(!fs.readFileSync(file, "utf8").includes("--hidden"));
  assert.deepEqual(await settings(false, false), [true, false]);
  await a.until("!$('modal').open");
  assert(!fs.existsSync(file));
  // A folder that cannot be created is reported, and nothing pretends to work.
  fs.rmdirSync(path.dirname(file));
  fs.writeFileSync(path.dirname(file), "");
  await a.js("$('setupOptions').click(); true");
  await a.until(
    "$('loginStart') !== null && !/undefined/.test($('content').textContent)",
  );
  await wait(300);
  if (!(await a.js("$('loginStart').disabled"))) {
    await a.js("$('loginStart').click(); $('save').click(); true");
    await a.until(
      "$('modal').open && /could not save the startup/.test($('content').textContent)",
    );
  }
  await quit(a);
  fs.rmSync(path.dirname(file));

  const state = () =>
    a.app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      return { visible: w.isVisible(), minimized: w.isMinimized() };
    });
  // No tray on this desktop: stay reachable from the taskbar.
  a = await open("login", {
    extra: ["--hidden"],
    env: { DBUS_SESSION_BUS_ADDRESS: "unix:path=/nonexistent" },
  });
  for (let i = 0; i < 50 && !(await state()).minimized; i++) await wait(100);
  assert.equal((await state()).minimized, true);
  await quit(a);

  // With a tray it starts out of sight, and a second launch brings it up.
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "gdbus"), "#!/bin/sh\necho '(true,)'\n", {
    mode: 0o755,
  });
  a = await open("login", {
    extra: ["--hidden"],
    env: { PATH: bin + ":" + process.env.PATH },
  });
  await wait(1500);
  assert.deepEqual(await state(), { visible: false, minimized: false });
  const again = async (...extra) => {
    const child = spawn(exe, args("login", extra), { stdio: "ignore" });
    await new Promise((r) => child.once("exit", r));
    await wait(500);
    return (await state()).visible;
  };
  assert.equal(await again("--hidden"), false);
  assert.equal(await again(), true);
  assert.notEqual(a.marker(), null, "A second launch removed the marker");
  await a.js("api.windowAction('hide'); true");
  await wait(500);
  assert.equal((await state()).visible, false);
  const link = "sugar://join/" + Buffer.alloc(97, 1).toString("base64url");
  assert.equal(await again("--hidden", link), true);
  await a.until(`$('url').value === ${JSON.stringify(link)}`);
  await quit(a);

  // The updater's trial start leaves nothing behind.
  a = await open("trial", { extra: ["--self-test"] });
  assert.equal(a.marker(), null);
  assert.equal(
    await a.js("api.setStartup({ enabled: true }).catch(() => 'refused')"),
    "refused",
  );
  await quit(a);
  assert(!fs.existsSync(file));
  console.log("Start at sign-in and hidden start passed");
}

(async () => {
  unit();
  const steps = { rooms, power, loops, hang, graphics, login };
  for (const name of process.env.ONLY?.split(",") || Object.keys(steps))
    await steps[name]();
  if (!process.env.ONLY) console.log("Lifecycle test passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const x of running) {
      const child = x.process();
      await Promise.race([x.close().catch(() => {}), wait(5000)]);
      if (child.exitCode === null) child.kill("SIGKILL");
    }
    fs.rmSync(root, { recursive: true, force: true });
    process.exit();
  });

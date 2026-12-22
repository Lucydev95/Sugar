// Status, game activity and Spotify with two real clients. SHOT=folder saves pictures.
// Needs dbus-daemon, busctl and a Python with the dbus and gi modules.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { spawn, spawnSync } = require("node:child_process");
const apps = [],
  helpers = [],
  root = path.join(process.cwd(), "tmp" + process.pid);
const player = `
import dbus, dbus.service, dbus.mainloop.glib, sys, threading, json
from gi.repository import GLib
dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.SessionBus()
props = {}
class Player(dbus.service.Object):
    @dbus.service.method("org.freedesktop.DBus.Properties", "ss", "v")
    def Get(self, iface, name): return props[name]
    @dbus.service.method("org.freedesktop.DBus.Properties", "s", "a{sv}")
    def GetAll(self, iface): return props
name = dbus.service.BusName("org.mpris.MediaPlayer2.spotify", bus)
Player(bus, "/org/mpris/MediaPlayer2")
def show(m):
    props["PlaybackStatus"] = m["state"]
    props["Metadata"] = dbus.Dictionary({
        "mpris:trackid": dbus.ObjectPath("/com/spotify/track/" + m["track"]),
        "mpris:length": dbus.UInt64(1000),
        "xesam:title": m["title"],
        "xesam:artist": dbus.Array(m["artists"], signature="s")}, signature="sv")
    print("ok", flush=True)
def read():
    for line in sys.stdin: GLib.idle_add(show, json.loads(line))
threading.Thread(target=read, daemon=True).start()
GLib.MainLoop().run()
`;
function python() {
  for (const p of [process.env.PYTHON, "python3", "/usr/bin/python3.12"])
    if (p && !spawnSync(p, ["-c", "import dbus, gi"]).status) return p;
  throw Error("Set PYTHON to a Python that has the dbus and gi modules");
}
const firstLine = (child) =>
  new Promise((ok, no) => {
    child.stdout.once("data", (d) => ok(String(d).trim()));
    child.once("exit", () => no(Error("Helper stopped")));
  });
async function open(i, name, env = {}) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + root + i,
    ],
    env: { ...process.env, ...env },
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(25000);
  await p.waitForLoadState();
  p.on("pageerror", (e) => {
    console.log(name, e.stack);
    process.exitCode = 1;
  });
  // Only recognised games may ever leave the computer.
  await app.evaluate(({ desktopCapturer, shell }) => {
    global.titles = [];
    global.links = [];
    desktopCapturer.getSources = async () =>
      global.titles.map((name, i) => ({ id: `window:9${i}:0`, name }));
    shell.openExternal = async (link) => void global.links.push(link);
  });
  await p.evaluate(() => {
    window.log = [];
    api.listen((m) => log.push(JSON.stringify(m)));
  });
  await p.fill("#nickname", name);
  return p;
}
(async () => {
  const bus = spawn("dbus-daemon", [
    "--session",
    "--nofork",
    "--print-address",
  ]);
  helpers.push(bus);
  const env = { DBUS_SESSION_BUS_ADDRESS: await firstLine(bus) };
  const spotify = spawn(python(), ["-c", player], {
    env: { ...process.env, ...env },
    stdio: ["pipe", "pipe", "inherit"],
  });
  helpers.push(spotify);
  const track = "4uLU6hMCjMI75M1A2tKUQC";
  async function plays(state, title, ...artists) {
    const done = firstLine(spotify);
    spotify.stdin.write(
      JSON.stringify({ state, title, artists, track }) + "\n",
    );
    await done;
  }
  await plays("Paused", "Nothing", "Nobody");

  const a = await open(1, "Mira"),
    b = await open(2, "Nova", env),
    [appA, appB] = apps;
  const close = (p) => p.click("#close");
  const click = (p, t) => p.getByRole("button", { name: t }).first().click();
  const closeAll = async () => {
    for (const p of [a, b]) if (await p.isVisible("#modal")) await close(p);
  };
  async function shot(p, name) {
    if (!process.env.SHOT) return;
    await p.waitForTimeout(350);
    await p.screenshot({ path: path.join(process.env.SHOT, name + ".png") });
  }
  await a.fill("#port", "47958");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  const connected = () =>
    Promise.all(
      [a, b].map((p) =>
        p.waitForFunction(
          () => [...peers.values()][0]?.dc?.readyState === "open",
        ),
      ),
    );
  async function join() {
    await b.click("#join");
    await b.fill("#url", invite);
    await b.click("#start");
    await b.waitForSelector("#room");
    await b.waitForFunction(() => users.length > 1);
  }
  await join();
  await connected();
  const uid = await b.evaluate(() => me);
  const nova = '#members [data-speaker="' + uid + '"]';
  const sees = (state) =>
    a.waitForFunction(
      ([id, state]) =>
        memberPresence(id) === state &&
        (state === "offline"
          ? !document.querySelector(`#members [data-speaker="${id}"]`)
          : document.querySelector(
              `#members [data-speaker="${id}"] .presenceMark`,
            ).dataset.state === state),
      [uid, state],
    );
  await sees("online");

  /* Do not disturb, with a duration, by keyboard */
  await b.focus("#me");
  await b.keyboard.press("Enter");
  await b.selectOption("#dndTime", "30");
  await sees("dnd");
  assert.equal(
    await a.getAttribute(nova + " .presenceMark", "aria-label"),
    "Do Not Disturb",
  );
  assert.match(
    await b.innerText('[data-presence="dnd"]'),
    /Until .*, then Online/,
  );
  await b.fill("#quickStatus", "Late night raid");
  await b.press("#quickStatus", "Enter");
  await a.waitForFunction(() => $("members").innerText.includes("Late night"));
  await b.evaluate(() => presenceSet("dnd", 0.02));
  await sees("online");
  await close(b);
  console.log("Status picker, duration and custom status passed");

  /* Idle */
  const idle = (seconds) =>
    appB.evaluate(({ powerMonitor }, seconds) => {
      powerMonitor.getSystemIdleTime = () => seconds;
      powerMonitor.emit("resume");
    }, seconds);
  await idle(599);
  await b.waitForTimeout(300);
  assert.equal(await b.evaluate(() => myPresence()), "online");
  await idle(600);
  await sees("idle");
  assert.match(await a.innerText("aside"), /idle · 1/i);
  await b.click('[data-room="Lounge"]');
  await b.waitForFunction(() => !!mic);
  await sees("online");
  await b.click("#voice");
  await sees("idle");
  // Notices the return by itself
  await appB.evaluate(({ powerMonitor }) => {
    powerMonitor.getSystemIdleTime = () => 0;
  });
  await sees("online");
  await appB.evaluate(({ powerMonitor }) => powerMonitor.emit("lock-screen"));
  await sees("idle");
  await appB.evaluate(({ powerMonitor }) => powerMonitor.emit("unlock-screen"));
  await sees("online");
  console.log("Idle, calls, return and screen lock passed");

  /* Games */
  await appB.evaluate(() => {
    global.titles = ["Secret bank - Chrome", "Hades II", "Private notes"];
  });
  await b.waitForFunction(() => liveGames.length === 1);
  assert(!(await b.evaluate(() => !!gameTick)), "Off by default");
  await b.click("#me");
  assert(!(await b.isChecked("#shareGame")));
  assert(!(await b.isChecked("#shareSong")));
  await b.locator("#shareGame").check();
  await a.waitForSelector(nova + " .activity");
  assert.match(
    await a.innerText(nova + " .activity"),
    /^Playing Hades II\s+just started$/,
  );
  /* Spotify */
  await plays("Playing", "Blinding <b>Lights</b>", "The Weeknd", "Friend");
  await b.locator("#shareSong").check();
  await a.waitForSelector(nova + " .activityNote");
  await shot(b, "status");
  await b.evaluate(() => ($("modal").scrollTop = 9999));
  await shot(b, "activity");
  await close(b);
  // An hour later
  await b.evaluate(() => {
    gamesOpen.get("Hades II").since -= 72 * 60000;
  });
  await b.click("#exit");
  await b.waitForSelector("#home");
  await sees("offline");
  await join();
  await connected();
  await a.waitForFunction(
    () => $("members").innerText.includes("1 h 12 min"),
    null,
    { timeout: 40000 },
  );
  await a.click(nova);
  await a.waitForSelector(".activityCard");
  // The song follows a moment later, and updates the open profile.
  await a.waitForFunction(() => $("content").innerText.includes("Lights"));
  assert.match(await a.innerText("#content"), /Blinding <b>Lights<\/b>/);
  assert.match(await a.innerText("#content"), /The Weeknd, Friend/);
  await shot(a, "profile");
  await click(a, "Open in Spotify");
  await a.waitForTimeout(200);
  assert.deepEqual(await appA.evaluate(() => global.links), [
    "spotify:track:" + track,
  ]);
  await plays("Paused", "Blinding", "The Weeknd");
  await a.waitForFunction(() => !$("content").innerText.includes("Lights"));
  await close(a);
  // The same game, and a stream one click away
  await appA.evaluate(() => (global.titles = ["Hades II"]));
  await a.click("#me");
  await a.locator("#shareGame").check();
  await a.waitForSelector(nova + " .activity.same");
  await close(a);
  await a.evaluate((id) => {
    const p = peers.get(id);
    p.sharing = true;
    p.remoteStream = "x";
    p.watch = () => (window.watched = true);
    streamPanel();
  }, uid);
  await a.waitForSelector(nova + " .activityWatch");
  await shot(a, "members");
  await a.focus(nova + " .activityWatch");
  await a.keyboard.press("Enter");
  assert(await a.evaluate(() => window.watched && !$("modal").open));
  await a.evaluate((id) => {
    peers.get(id).sharing = false;
    delete peers.get(id).watch;
    streamPanel();
  }, uid);
  await a.waitForSelector(nova + " .activityWatch", { state: "detached" });
  // Hiding one game
  await b.click("#me");
  await click(b, "Never show Hades II");
  await a.waitForSelector(nova + " .activity", { state: "detached" });
  await click(b, "Allow Hades II");
  await a.waitForSelector(nova + " .activity");
  await b.locator("#shareGame").uncheck();
  await a.waitForSelector(nova + " .activity", { state: "detached" });
  await close(b);
  assert(!/bank|Private notes/.test((await a.evaluate(() => log)).join()));
  console.log("Games, songs, links, per-game hiding and Watch passed");

  /* Invisible */
  await b.click('[data-room="Lounge"]');
  await b.waitForFunction(() => !!mic && member(me).voice);
  await b.click("#me");
  await b.click('[data-presence="invisible"]');
  assert.match(await b.innerText("#content"), /leave voice/);
  await b.locator("#content .primary").click();
  await sees("offline");
  await a.waitForFunction(() => !peers.size && users.length === 1);
  await b.waitForFunction(() => !peers.size && !mic && users.length === 2);
  assert.equal(
    await b.getAttribute('[data-presence="invisible"]', "aria-pressed"),
    "true",
  );
  await shot(b, "invisible");
  await close(b);
  await a.evaluate(() => (log.length = 0));
  await b.fill("#message", "still reading");
  await b.press("#message", "Enter");
  await a.waitForFunction(() => $("posts").innerText.includes("still reading"));
  await a.fill("#message", "who wrote that?");
  await a.press("#message", "Enter");
  await b.waitForFunction(() => $("posts").innerText.includes("who wrote"));
  // Private chat explains itself
  await b.evaluate(() => directChat(users.find((u) => u.id !== me).id));
  await b.waitForSelector("#dmHidden");
  assert(await b.isDisabled("#dmText"));
  await shot(b, "private");
  await close(b);
  // Declining keeps everything as it was
  await b.click('[data-room="Lounge"]');
  await click(b, "Stay invisible");
  await b.waitForTimeout(300);
  assert(await b.evaluate(() => !mic && myPresence() === "invisible"));
  assert(
    !(await a.evaluate(() => log)).some((m) =>
      /^{"type":"(users|pres)/.test(m),
    ),
  );
  // Reconnecting never shows them, not even for a moment
  await b.click("#exit");
  await b.waitForSelector("#home");
  await join();
  await b.waitForTimeout(1500);
  assert.equal(await b.evaluate(() => myPresence()), "invisible");
  assert(await b.evaluate(() => !peers.size));
  assert(
    !(await a.evaluate(() => log)).some((m) => m.startsWith('{"type":"users')),
  );
  // The host still finds them in Server settings
  await a.click("#manage");
  await a.click("#adminTab-members");
  await a.waitForFunction(() => $("content").innerText.includes("Invisible"));
  await close(a);
  console.log("Hiding, posting, private chat and reconnecting passed");

  /* Back again, through the question before joining a party and voice */
  await a.click("#startParty");
  await a.fill("#partyTitle", "Raid");
  await a.click("#partyCreate");
  await b.click(".partyRow");
  await b.locator("#content .primary").click();
  await b.waitForFunction(() => inParty() && !!mic);
  await sees("online");
  await connected();
  await b.click("#me");
  await b.click('[data-presence="invisible"]');
  assert.match(
    await b.innerText("#content"),
    /leave voice and leave the party/,
  );
  await b.locator("#content .primary").click();
  await sees("offline");
  await b.waitForFunction(() => !inParty() && !mic);
  await close(b);
  await b.click('[data-room="Lounge"]');
  await b.locator("#content .primary").click();
  await b.waitForFunction(() => !!mic && member(me).voice);
  await connected();
  await sees("online");
  // Direct messages work over the new connection
  await b.evaluate(() => directChat([...peers.keys()][0]));
  await b.waitForFunction(() => !$("dmSend").disabled);
  await b.fill("#dmText", "back");
  await b.press("#dmText", "Enter");
  await a.waitForFunction(() =>
    Object.values(book).some((c) => c.messages.at(-1)?.text === "back"),
  );
  await closeAll();
  console.log("Party, voice and direct connections after returning passed");

  /* An older host */
  await b.evaluate(() => {
    features = [];
    openPresence();
  });
  assert(await b.isDisabled('[data-presence="invisible"]'));
  assert.match(await b.innerText("#content"), /older Sugar/);
  console.log("Older hosts passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
    for (const h of helpers) h.kill();
  });

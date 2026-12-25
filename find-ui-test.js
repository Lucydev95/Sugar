// History search, bookmarks, mentions and notifications in the desktop app.
const { _electron } = require("playwright"),
  assert = require("node:assert"),
  fs = require("node:fs"),
  path = require("node:path"),
  { randomUUID } = require("node:crypto");
const apps = [],
  names = { 1: "Mira", 2: "Nova Star", 3: "Nova" },
  shots = process.env.SHOTS;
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
  p.setDefaultTimeout(15000);
  await p.waitForFunction(() => document.readyState === "complete");
  p.failures = [];
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    p.failures.push(e.message);
  });
  await p.fill("#nickname", names[i]);
  p.main = app;
  return p;
}
const shot = (p, name) =>
  shots && p.screenshot({ path: path.join(shots, name + ".png") });
const say = async (p, text) => {
  await p.fill("#message", text);
  await p.press("#message", "Escape");
  await p.press("#message", "Enter");
};
// Records desktop notifications instead of showing them.
const record = (p) =>
  p.main.evaluate(({ Notification, Tray }) => {
    globalThis.sent = [];
    // Windows shows them at the tray icon instead.
    Tray.prototype.displayBalloon = function (o) {
      globalThis.sent.push({
        title: o.title,
        body: o.content,
        emit: () => this.emit("balloon-click"),
      });
    };
    Notification.isSupported = () => true;
    Notification.prototype.show = function () {
      globalThis.sent.push(this);
    };
  });
const sent = (p) =>
  p.main.evaluate(() =>
    globalThis.sent.map((n) => ({ title: n.title, body: n.body })),
  );
const forget = (p) => p.main.evaluate(() => void (globalThis.sent = []));
async function until(fn, what) {
  for (let n = 0; n < 200; n++) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw Error("Timed out: " + what + " " + JSON.stringify(await fn(true)));
}
const hide = async (p) => {
  await p.main.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].hide(),
  );
  await p.waitForFunction(() => !windowFocused);
};
const focus = async (p) => {
  await p.main.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.show();
    w.focus();
  });
  await p.waitForFunction(() => windowFocused);
};
// The burst window of earlier alerts is over.
const calm = (p) =>
  p.evaluate(() => {
    dropBursts();
    recentAlerts = [];
    alertCards.replaceChildren();
  });
(async () => {
  const a = await open(1);
  await a.fill("#port", "47893");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const owner = await a.evaluate(() => me);
  await a.click("#exit");
  await a.click("#content button:has-text('Stop server')");
  await a.waitForSelector("#home");
  // A long history from before.
  const rooms = path.join(process.cwd(), "tmp" + process.pid + "1", "rooms"),
    room = fs
      .readdirSync(rooms)
      .find((f) => f.endsWith(".json"))
      .slice(0, -5);
  const start = Date.now() - 40 * 86400000;
  const old = Array.from({ length: 3000 }, (_, n) => ({
    type: "post",
    id: randomUUID(),
    channel: n % 5 ? "general" : "gaming",
    from: n % 2 ? owner : "f".repeat(32),
    name: n % 2 ? "Mira" : "Old Friend",
    text: "chatter " + n,
    time: start + n * 1000000,
  }));
  old[101].text = "Remember the <b>lighthouse</b> meetup, https://example.org";
  old[102].text = "The lighthouse closes at nine";
  old[104].text = "my old secret";
  const edits = [
    { type: "edit", from: old[104].from, id: old[104].id, text: "tidy words" },
  ];
  fs.appendFileSync(
    path.join(rooms, room + ".jsonl"),
    [...old, ...edits].map((m) => JSON.stringify(m) + "\n").join(""),
  );
  await a.click("#saved button:has-text('Night Shift')");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  const b = await open(2),
    c = await open(3);
  for (const p of [b, c]) {
    await p.click("#join");
    await p.fill("#url", invite);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  for (const p of [a, b, c]) {
    await p.waitForFunction(
      () =>
        peers.size === 2 &&
        [...peers.values()].every((x) => x.dc?.readyState === "open"),
    );
    await record(p);
  }

  /* Search */
  await focus(b);
  await b.keyboard.press("ControlOrMeta+k");
  await b.fill("#inboxQuery", "lighthouse");
  await b.waitForFunction(
    () => document.querySelectorAll(".inboxResult").length === 2,
  );
  await b.waitForFunction(() =>
    /full history/.test($("inboxState").textContent),
  );
  assert.equal(await b.locator(".inboxResult mark").count(), 2);
  assert.equal(await b.locator(".inboxResult b").count(), 0);
  await shot(b, "search");
  await b.check("#findLink");
  await b.waitForFunction(
    () => document.querySelectorAll(".inboxResult").length === 1,
  );
  await b.uncheck("#findLink");
  await b.selectOption("#findPerson", owner);
  await b.waitForFunction(
    () =>
      document.querySelectorAll(".inboxResult").length === 1 &&
      /full history/.test($("inboxState").textContent),
  );
  assert.match(await b.innerText(".inboxResult"), /Remember the <b>/);
  await b.selectOption("#findPerson", "");
  await b.fill("#inboxQuery", "secret");
  await b.waitForFunction(() =>
    /full history/.test($("inboxState").textContent),
  );
  assert.equal(await b.locator(".inboxResult").count(), 0);
  // A day in the past, found by date alone, and more pages.
  await b.fill("#inboxQuery", "");
  const day = await b.evaluate(
    (t) => {
      const d = new Date(t),
        two = (n) => String(n).padStart(2, "0");
      return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join(
        "-",
      );
    },
    start + 5 * 86400000,
  );
  await b.fill("#findAfter", day);
  await b.fill("#findBefore", day);
  await b.waitForSelector("#inboxMore");
  assert.equal(await b.locator(".inboxResult").count(), 40);
  await b.click("#inboxMore");
  await b.waitForFunction(
    () => document.querySelectorAll(".inboxResult").length === 80,
  );
  await b.fill("#findAfter", "");
  await b.fill("#findBefore", "");
  await b.fill("#inboxQuery", '"lighthouse closes"');
  await b.click(".inboxResult");
  await b.waitForSelector(".contextTarget");
  assert.match(await b.innerText(".contextTarget"), /closes at nine/);
  assert.match(
    await b.innerText("#contextPosts"),
    /tidy words · edited|edited/,
  );
  assert(!(await b.innerText("#contextPosts")).includes("secret"));
  assert.equal(await b.innerText("#heading"), "#general");
  await shot(b, "context");
  const count = () => b.locator("#contextPosts article").count();
  assert.equal(await count(), 25);
  await b.click("#contextNewer");
  await until(async () => (await count()) === 50, "newer page");
  await b.click("#contextOlder");
  await until(async () => (await count()) > 60, "older page");
  // Only the bookmark tool works on messages the host no longer changes.
  assert.equal(
    await b.locator(".contextTarget .messageTools button").count(),
    1,
  );
  await b.evaluate(() =>
    document.querySelector(".contextTarget .bookmarkTool").click(),
  );
  await b.click("#content button:has-text('Back to results')");
  await b.waitForSelector(".inboxResult");
  assert.equal(await b.inputValue("#inboxQuery"), '"lighthouse closes"');
  await b.click("#close");
  // The channel filter hands over to the full search.
  await b.fill("#search", "chatter 77");
  await b.press("#search", "Enter");
  assert.equal(await b.inputValue("#findChannel"), "general");
  await b.waitForSelector(".inboxResult");
  // An older host: loaded messages only, and Sugar says so.
  await b.evaluate(() => {
    features = [];
    $("inboxQuery").value = "lighthouse";
    $("inboxQuery").oninput();
  });
  assert.match(await b.innerText("#inboxState"), /newer Sugar/);
  assert.equal(await b.locator(".inboxResult").count(), 0);
  await b.evaluate(() => (features = ["search"]));
  await b.click("#close");

  /* Bookmarks */
  await say(a, "Bring the board game");
  await b.waitForSelector("article:has-text('Bring the board game')");
  await b.hover("article:has-text('Bring the board game')");
  await b.click(
    "article:has-text('Bring the board game') [aria-label='Bookmark']",
  );
  await b.click("#bookmarks");
  assert.equal(await b.locator(".bookmark").count(), 2);
  await b.fill(".bookmark >> nth=0 >> input", "for Friday");
  await b.press(".bookmark >> nth=0 >> input", "Enter");
  await b.fill("#bookmarkQuery", "friday");
  assert.equal(await b.locator(".bookmark").count(), 1);
  await b.fill("#bookmarkQuery", "");
  await shot(b, "bookmarks");
  await b.click(".bookmark:has-text('lighthouse') >> text=Jump to message");
  await b.waitForSelector(".contextTarget");
  await b.click("#close");
  // The owner deletes the other one.
  await a.hover("article:has-text('Bring the board game')");
  await a.click(
    "article:has-text('Bring the board game') [aria-label='Delete message']",
  );
  await a.click("#content .danger");
  await b.waitForFunction(() => bookmarks().length === 1);
  assert(
    !(await b.evaluate(() => localStorage["bookmarks." + me])).includes(
      "board",
    ),
  );
  // Storage full: nothing is lost and Sugar says so.
  await b.evaluate(() => {
    const real = Storage.prototype.setItem;
    window.fill = "x".repeat(1000);
    for (let n = 1048576; n > 100; n = n >> 1)
      for (;;)
        try {
          localStorage.setItem("fill" + Math.random(), "x".repeat(n));
        } catch {
          break;
        }
    toggleBookmark(posts.at(-1));
    Storage.prototype.setItem = real;
  });
  assert.match(await b.innerText("#toast"), /storage full/);
  assert.equal(await b.evaluate(() => bookmarks().length), 1);
  await b.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith("fill")) delete localStorage[k];
  });

  /* Suggestions */
  await focus(a);
  await a.fill("#message", "");
  await a.locator("#message").pressSequentially("hi @no");
  await a.waitForSelector("#mentionList .suggestion");
  assert.deepEqual((await a.locator(".suggestion b").allInnerTexts()).sort(), [
    "Nova",
    "Nova Star",
  ]);
  await shot(a, "mention");
  while (
    (await a.innerText('.suggestion[aria-selected="true"] b')) !== "Nova Star"
  )
    await a.keyboard.press("ArrowDown");
  await a.keyboard.press("Enter");
  assert.equal(await a.inputValue("#message"), "hi @Nova Star ");
  assert(await a.isHidden("#mentionList"));
  await a.locator("#message").pressSequentially("and @");
  await a.waitForSelector("#mentionList .suggestion:has-text('everyone')");
  await a.keyboard.press("Escape");
  assert(await a.isHidden("#mentionList"));
  await a.keyboard.press("Enter");
  await b.waitForSelector("article.mentioned .mention.toMe");
  assert.equal(await b.innerText("article .mention.toMe"), "@Nova Star");
  // Nova is somebody else.
  await c.waitForSelector("article .mention:not(.toMe)");
  assert.equal(await c.locator("article.mentioned").count(), 0);
  // Members are not offered @everyone, and typing it has no effect.
  await b.locator("#message").pressSequentially("@every");
  assert(await b.isHidden("#mentionList"));
  await b.locator("#message").pressSequentially("one hey");
  await b.press("#message", "Enter");
  await c.waitForSelector("article:has-text('@everyone hey')");
  assert.equal(await c.locator("article .toMe").count(), 0);
  // A forged direct copy does not help.
  await b.evaluate(() => {
    for (const p of peers.values())
      p.dc.send(
        JSON.stringify({
          type: "chat",
          channel: "general",
          id: crypto.randomUUID(),
          text: "@everyone forged",
          all: true,
        }),
      );
  });
  await c.waitForSelector("article:has-text('forged')");
  assert.equal(await c.locator("article .toMe").count(), 0);
  // Emoji and mentions in one message, without markup.
  await say(a, "@everyone :gg: <i>now</i> @Nova!");
  await c.waitForSelector("article.mentioned img.art");
  assert.equal(await c.locator("article.mentioned .mention.toMe").count(), 2);
  assert.equal(await c.locator("article.mentioned p i").count(), 0);
  const added = await a.evaluate(() => {
    $("message").value = "";
    return posts.at(-1).text;
  });
  assert.equal(added, "@everyone :gg: <i>now</i> @Nova!");

  /* Notifications */
  await hide(b);
  await calm(b);
  await forget(b);
  await say(a, "just chatting");
  await say(a, "@Nova Star are <b>you</b> & me on?");
  await until(async () => (await sent(b)).length === 1, "mention alert");
  assert.deepEqual(await sent(b), [
    {
      title: "Mira in #general",
      // Linux desktops read markup in notifications. Windows does not.
      body:
        process.platform === "win32"
          ? "@Nova Star are <b>you</b> & me on?"
          : "@Nova Star are &lt;b&gt;you&lt;/b&gt; &amp; me on?",
    },
  ]);
  // An edit is not a new message.
  await a.hover("article:has-text('just chatting')");
  await a.click("article:has-text('just chatting') [title='Edit']");
  await a.fill("#content textarea", "@Nova Star edited in");
  await a.click("#content button:has-text('Save edit')");
  await b.waitForSelector("article:has-text('edited in')", {
    state: "attached",
  });
  assert.equal((await sent(b)).length, 1);
  // Clicking opens the window at the message, also from the tray.
  await b.evaluate(() => select("off-topic"));
  await b.main.evaluate(() => globalThis.sent[0].emit("click"));
  await b.waitForFunction(() => windowFocused && channel === "general");
  // A burst becomes one more notification.
  await hide(b);
  await calm(b);
  await forget(b);
  await a.evaluate(() => {
    for (let n = 0; n < 6; n++) {
      $("message").value = "@Nova Star ping " + n;
      $("compose").requestSubmit();
    }
  });
  await until(async (all) => {
    const list = await sent(b);
    return all
      ? [list, await b.evaluate(() => [windowFocused, channel])]
      : list.length === 2;
  }, "burst summary");
  assert.deepEqual(await sent(b), [
    { title: "Mira in #general", body: "@Nova Star ping 0" },
    {
      title: "5 new mentions in #general",
      body: "Mira in #general: @Nova Star ping 5",
    },
  ]);
  // On screen in the same channel: nothing. In another channel: a card in Sugar.
  await focus(b);
  await calm(b);
  await forget(b);
  await say(a, "@Nova Star same place");
  await b.waitForSelector("article:has-text('same place')");
  assert.equal(await b.locator(".alertCard").count(), 0);
  await b.evaluate(() => select("off-topic"));
  await b.click("#friends");
  await say(a, "@Nova Star over here");
  await b.waitForSelector(".alertCard");
  await shot(b, "alert");
  assert.equal((await sent(b)).length, 0);
  await b.click(".alertOpen");
  await b.waitForFunction(() => channel === "general" && !$("modal").open);
  assert.equal(await b.locator(".alertCard").count(), 0);

  // Channel settings by right-click: everything, then muted.
  await b.click("#channels button:has-text('gaming')", { button: "right" });
  await b.click("#channelMenu >> text=Notification settings");
  await b.selectOption("#channelLevel", "all");
  await shot(b, "notifications");
  await b.click("#close");
  await hide(b);
  await calm(b);
  await forget(b);
  await a.click("#channels button:has-text('gaming')");
  await say(a, "anyone up?");
  await until(async () => (await sent(b)).length === 1, "all messages");
  await focus(b);
  await b.click("#channels button:has-text('gaming')", { button: "right" });
  await b.click("#channelMenu >> text=Notification settings");
  await b.click("#muteDay");
  assert.match(await b.innerText(".muteRow"), /Muted until/);
  await b.click("#close");
  await b.evaluate(() => {
    pendingPosts.clear();
    tabs();
  });
  await hide(b);
  await calm(b);
  await forget(b);
  await say(a, "@Nova Star quiet please");
  await b.waitForFunction(() => /gaming.*1/s.test($("channels").textContent));
  assert.equal((await sent(b)).length, 0);
  assert.equal(await b.locator("#channels .silenced").count(), 1);
  assert.equal(await b.locator("#channels .tagged").count(), 0);
  assert.equal(await b.evaluate(() => $("inboxCount").hidden), true);
  // The settings follow a rename.
  await a.evaluate(() =>
    api.send({
      type: "renameChannel",
      kind: "text",
      key: "gaming",
      value: "play",
    }),
  );
  await b.waitForFunction(
    () => channels.includes("play") && channelMuted("play"),
  );
  // A timed mute ends by itself.
  await b.evaluate(() => {
    alertSettings().channels.play.mute = Date.now() + 700;
    saveAlertSettings();
  });
  await b.waitForFunction(() => !document.querySelector("#channels .silenced"));

  // Private messages, without their text when previews are off.
  await b.evaluate(() => {
    alertSettings().preview = false;
    saveAlertSettings();
  });
  const dm = (text) =>
    a.evaluate(
      ([name, text]) =>
        privateChat.send(
          [...peers.values()].find((p) => p.user.name === name),
          text,
        ),
      ["Nova Star", text],
    );
  await a.waitForFunction(() => [...peers.values()].every((p) => p.secure));
  assert(await dm("psst"));
  await until(async () => (await sent(b)).length === 1, "private message");
  // Windows does not show an alert without any text.
  assert.deepEqual(await sent(b), [
    {
      title: "Private message from Mira",
      body: process.platform === "win32" ? " " : "",
    },
  ]);
  await b.main.evaluate(() => globalThis.sent[0].emit("click"));
  await b.waitForSelector("#dmList");
  // Private history is searched here and never sent to the host.
  await b.main.evaluate(({ ipcMain }) => {
    globalThis.packets = [];
    ipcMain.on("send", (_, m) => globalThis.packets.push(m.type));
  });
  await b.click("#close");
  await b.click("#inbox");
  await b.selectOption("#inboxMode", "Private messages");
  await b.fill("#inboxQuery", "psst");
  assert.equal(await b.locator(".inboxResult").count(), 1);
  await b.waitForTimeout(400);
  assert.match(await b.innerText("#inboxState"), /this device only/);
  const packets = await b.main.evaluate(() => globalThis.packets);
  assert(!packets.includes("search"), "a private search left the device");
  await b.click("#close");
  // Do Not Disturb: only reminders, and only inside Sugar.
  await hide(b);
  await calm(b);
  await forget(b);
  const quiet = await b.evaluate(() => {
    const before = window.myPresence;
    window.myPresence = () => "dnd";
    const out = [
      alertUser({ kind: "dm", title: "x" }),
      alertUser({ kind: "mention", title: "x", channel: "general" }),
      shouldNotify("join"),
      alertUser({ kind: "event", title: "Raid night", body: "Starts now" }),
      document.querySelectorAll(".alertCard").length,
    ];
    window.myPresence = before;
    return out;
  });
  assert.deepEqual(quiet, [false, false, false, true, 1]);
  assert.equal((await sent(b)).length, 0);
  // Joining shows history without alerts, and settings are kept.
  await focus(b);
  await b.click("#exit");
  await b.waitForSelector("#home");
  await b.click("#join");
  await b.fill("#url", invite);
  await forget(b);
  await hide(b);
  await b.evaluate(() => $("setup").requestSubmit());
  await b.waitForFunction(() => me && posts.length > 400);
  await b.waitForTimeout(500);
  assert.equal((await sent(b)).length, 0);
  assert.equal(await b.evaluate(() => alertSettings().preview), false);
  assert.equal(await b.evaluate(() => bookmarks().length), 1);
  for (const p of [a, b, c]) assert.deepEqual(p.failures, []);
  console.log(
    "History search, context, bookmarks, mentions, alerts, mutes, private messages and Do Not Disturb passed",
  );
})()
  .catch(async (e) => {
    console.error(e);
    process.exitCode = 1;
    for (const [i, app] of apps.entries())
      await app
        .windows()[0]
        ?.screenshot({ path: "failure" + i + ".png" })
        .catch(() => {});
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

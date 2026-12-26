// Streams and chat in their own windows, with two real clients under X11.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  { place } = require("./app/popout-main");
const port = process.env.PORT || "47933";
const apps = [],
  dirs = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(check, what, ms = 12000) {
  const end = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > end) throw Error("Timed out: " + what);
    await wait(100);
  }
}
function placing() {
  const one = { x: 0, y: 0, width: 1920, height: 1040 },
    two = { x: 1920, y: 0, width: 1280, height: 984 };
  const at = (saved, areas = [one, two], shift) =>
    place("stream", saved, areas, shift);
  const saved = { x: 2000, y: 40, width: 700, height: 500 };
  assert.deepEqual(at(saved), saved);
  assert.deepEqual(at(saved, undefined, 36), { ...saved, x: 2036, y: 76 });
  // The second screen is unplugged, or the title bar is out of reach.
  for (const [bad, areas] of [
    [saved, [one]],
    [{ ...saved, y: -300 }, [one, two]],
    [{ ...saved, y: 1030 }, [one, two]],
    [{ ...saved, x: -650 }, [one, two]],
    [{ ...saved, x: "9" }, [one, two]],
    [{ ...saved, x: 1e300 }, [one, two]],
  ]) {
    const got = at(bad, areas);
    assert(!("x" in got) && !("y" in got), JSON.stringify(bad));
  }
  for (const bad of [undefined, null, 5, "x", [], { width: "a", height: {} }])
    assert.deepEqual(at(bad), { width: 960, height: 580 });
  const huge = at({ x: 0, y: 0, width: 9000, height: 9000 }, [one]);
  assert(huge.width === 1920 && huge.height === 1040);
  assert.equal(at({ width: 1, height: 1 }).width, 340);
}
async function open(i, dir = process.cwd() + "/tmp" + process.pid + i) {
  dirs.push(dir);
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + dir,
    ],
    timeout: 30000,
  });
  apps[i - 1] = app;
  const p = await app.firstWindow();
  p.setDefaultTimeout(16000);
  const watch = (page, name) => {
    page.on("pageerror", (e) => {
      console.log(name, e.message);
      process.exitCode = 1;
    });
    page.on("console", (m) => {
      if (m.type() !== "log") console.log(name, m.text().slice(0, 200));
    });
  };
  watch(p, i);
  app.on("window", (w) => watch(w, i + " window"));
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const shot = (p, name) =>
  process.env.SHOTS && p.screenshot({ path: process.env.SHOTS + "/" + name });
(async () => {
  placing();
  const a = await open(1),
    b = await open(2),
    app = apps[1];
  const extra = () => app.windows().filter((w) => w !== b);
  const closed = (n = 0) =>
    until(() => extra().length === n, n + " extra windows left");
  async function pop(page, selector) {
    const [w] = await Promise.all([
      app.waitForEvent("window"),
      page.click(selector),
    ]);
    w.setDefaultTimeout(10000);
    await w.waitForSelector("#windowControls");
    return w;
  }
  // Runs in the main process with the window that shows this page.
  const native = async (w, fn, arg) =>
    (await app.browserWindow(w)).evaluate(fn, arg);

  await a.fill("#title", "Moon Club");
  await a.fill("#port", port);
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  const join = async () => {
    await b.click("#join");
    await b.fill("#url", invite);
    await b.click("#start");
    await b.waitForSelector("#room");
    for (const p of [a, b])
      await p.waitForFunction(
        () => [...peers.values()][0]?.dc?.readyState === "open",
      );
  };
  await join();

  /* Nothing else may open a window. */
  assert.deepEqual(
    await b.evaluate(() =>
      [
        ["about:blank", ""],
        ["about:blank", "_blank"],
        ["about:blank", "sugar-other"],
        ["about:blank", "sugar-chat-1"],
        ["about:blank", "sugar-stream-x"],
        ["about:blank#x", "sugar-chat"],
        ["https://example.com", "sugar-chat"],
        ["index.html", "sugar-chat"],
        ["file:///etc/passwd", "sugar-stream-1"],
      ].map(([url, name]) => {
        const w = window.open(url, name);
        return !!w && !w.closed;
      }),
    ),
    Array(9).fill(false),
  );
  await wait(300);
  assert.equal(extra().length, 0);
  console.log("Placement and window policy passed");

  /* A shared screen with moving pixels */
  await apps[0].evaluate(async ({ BrowserWindow }, file) => {
    global.game = new BrowserWindow({
      width: 840,
      height: 500,
      x: 700,
      y: 420,
      autoHideMenuBar: true,
    });
    await game.loadFile(file);
    await game.webContents.executeJavaScript(
      "let n=0;setInterval(()=>document.body.style.background=`hsl(${n+=9} 80% 40%)`,60);0",
    );
  }, process.cwd() + "/game-fixture.html");
  async function share() {
    await a.evaluate(() => $("share").onclick());
    await a.click("button:has-text('Games & windows')");
    await a.click("[title='Orbit Run']");
    await a.selectOption("#size", "720");
    await a.selectOption("#fps", "30");
    await a.click("#begin");
    await b.click("#live .streamCard");
    await b.waitForFunction(
      () => document.querySelector("#streams video")?.videoWidth > 0,
    );
  }
  await share();
  const colors = (page) =>
    page.evaluate(async () => {
      const v = document.querySelector("video"),
        c = new OffscreenCanvas(32, 32).getContext("2d", {
          willReadFrequently: true,
        }),
        seen = new Set();
      for (let i = 0; i < 12; i++) {
        c.drawImage(v, 0, 0, 32, 32);
        seen.add(c.getImageData(4, 28, 1, 1).data.join());
        await new Promise((r) => setTimeout(r, 90));
      }
      return seen.size;
    });
  const reports = async () => {
    const since = await a.evaluate(() => performance.now());
    await a.waitForFunction(
      (t) => {
        const r = [...peers.values()][0].report;
        return r?.time > t && r.fps > 5 && r.width > 0;
      },
      since,
      { timeout: 9000 },
    );
  };
  await shot(b, "main-tile.png");
  await b.hover("#streams figure");
  let tv = await pop(b, ".tilePop");
  await tv.waitForFunction(
    () => document.querySelector("video")?.videoWidth > 0,
  );
  assert((await colors(tv)) > 3, "video moves in the pop-out");
  assert(await b.isHidden("#streams"));
  assert.equal(await tv.innerText(".popBar b"), "Mira");
  assert.equal(await tv.title(), "Mira’s stream · -Sugar-");
  assert.equal(await tv.evaluate(() => document.compatMode), "CSS1Compat");
  await reports();
  await tv.waitForFunction(() =>
    /Mira · \d+×\d+ · [\d.]+ fps/.test(
      document.querySelector("figcaption").textContent,
    ),
  );
  assert.deepEqual(
    await tv.evaluate(() => [typeof bridge, typeof require, typeof process]),
    ["undefined", "undefined", "undefined"],
  );
  assert.deepEqual(
    await tv.evaluate(() =>
      ["about:blank", "https://example.com"].map(
        (u) => !!window.open(u, "sugar-stream-77"),
      ),
    ),
    [false, false],
  );
  assert.deepEqual(
    await native(tv, (w) => {
      const p = w.webContents.getLastWebPreferences();
      return [p.sandbox, p.contextIsolation, !!p.nodeIntegration, !!p.preload];
    }),
    [true, true, false, false],
  );
  // The pop-out is offered neither as a game nor as something to share.
  const listed = await b.evaluate(async () => [
    ...(await api.windowTitles()).map((x) => x.name),
    ...(await api.sources()).map((x) => x.name),
  ]);
  assert(listed.some((x) => x.includes("Orbit Run")));
  assert(!listed.some((x) => x.includes("stream ·")), listed.join());
  await shot(tv, "stream.png");
  await shot(b, "main-popped.png");

  /* Sound */
  await a.evaluate(() => {
    window.tone = new AudioContext().createMediaStreamDestination();
    display.addTrack(tone.stream.getAudioTracks()[0]);
    updateMedia();
  });
  await tv.waitForFunction(() => !document.querySelector(".tileVolume").hidden);
  await tv.hover("figure");
  await tv.fill(".tileVolume input", "50");
  assert.equal(
    await b.evaluate(() => [...peers.values()][0].game.volume),
    0.4,
  );
  await tv.click(".tileMute");
  assert.equal(await b.evaluate(() => [...peers.values()][0].game.volume), 0);
  await tv.click(".tileMute");
  await shot(tv, "stream-hover.png");

  /* Window controls */
  await tv.click("#maxWindow");
  await tv.waitForSelector("#maxWindow.restoring");
  await tv.click("#maxWindow");
  await tv.waitForSelector("#maxWindow:not(.restoring)");
  assert(
    await tv.evaluate(() => {
      const mid = (s) => {
        const r = document.querySelector(s).getBoundingClientRect();
        return r.top + r.height / 2;
      };
      return Math.abs(mid("#maxWindow") - mid(".popPin")) < 2;
    }),
    "window buttons line up",
  );
  await tv.click(".popPin");
  await tv.waitForSelector('.popPin[aria-pressed="true"]');
  assert(await native(tv, (w) => w.isAlwaysOnTop()));
  await tv.dblclick("video");
  await tv.waitForFunction(
    () => document.fullscreenElement?.tagName === "FIGURE",
  );
  await until(() => native(tv, (w) => w.isFullScreen()), "full screen");
  await tv.dblclick("video");
  await tv.waitForFunction(() => !document.fullscreenElement);
  await until(async () => !(await native(tv, (w) => w.isFullScreen())), "back");
  await tv.click("#minWindow");
  await until(() => native(tv, (w) => w.isMinimized()), "minimized");
  await b.click("#live button:has-text('Show window')");
  await until(
    () => native(tv, (w) => !w.isMinimized() && w.isVisible()),
    "shown again",
  );
  console.log("Stream window, sound, full screen and controls passed");

  /* Theme */
  await b.evaluate(() => {
    const root = document.documentElement;
    root.classList.add("evil", "compact");
    root.dataset.theme = "test";
    root.style.setProperty("--accent", "#ff4056");
  });
  await tv.waitForFunction(() => {
    const root = document.documentElement;
    return (
      root.matches(".evil.compact[data-theme=test]") &&
      getComputedStyle(root).getPropertyValue("--accent") === "#ff4056"
    );
  });
  await shot(tv, "stream-evil.png");
  await b.evaluate(() => {
    delete document.documentElement.dataset.theme;
    applyLook(prefs);
  });
  await tv.waitForFunction(
    () => !document.documentElement.matches(".evil, [data-theme]"),
  );

  /* The main window goes to the tray while the stream plays on. */
  await b.click("#hideWindow");
  await until(() => native(b, (w) => !w.isVisible()), "main hidden");
  await reports();
  assert((await colors(tv)) > 3, "video moves with the main window hidden");
  await native(tv, (w) => w.setBounds({ x: 420, y: 210, width: 620, height: 400 }));
  await wait(300);
  const spot = await native(tv, (w) => w.getBounds());
  await tv.click("#hideWindow");
  await closed();
  assert(await native(b, (w) => !w.isVisible()), "main stays hidden");
  await app.evaluate(({ app }) => app.emit("second-instance", {}, []));
  await b.waitForSelector("#streams video");
  assert((await colors(b)) > 3, "video is back in the main window");
  await reports();
  assert(await b.isHidden("#live"));

  /* Two at once, and the remembered place */
  await b.evaluate(() => {
    const c = Object.assign(document.createElement("canvas"), {
      width: 320,
      height: 180,
    });
    c.getContext("2d").fillRect(0, 0, 320, 180);
    const fig = el("figure"),
      v = el("video");
    v.srcObject = c.captureStream(5);
    v.muted = v.autoplay = true;
    fig.id = "second";
    fig.append(v, el("figcaption", "Kai"));
    button(fig, "", () => {}, "x").className = "tileClose";
    tileControls(fig);
    popouts.tile(fig, { user: { name: "Kai" } });
    $("streams").append(fig);
  });
  await b.hover("#streams figure:first-child");
  await shot(b, "main-two.png");
  tv = await pop(b, "#streams figure:first-child .tilePop");
  const again = await native(tv, (w) => w.getBounds());
  for (const key of ["x", "y", "width", "height"])
    assert(Math.abs(spot[key] - again[key]) < 12, key + JSON.stringify([spot, again]));
  assert(await native(tv, (w) => w.isAlwaysOnTop()));
  await tv.click(".popPin");
  const kai = await pop(b, "#second .tilePop");
  await closed(2);
  assert.equal(await b.locator("#live .popRow").count(), 2);
  // It cannot be steered elsewhere.
  await kai.evaluate(() => {
    location.href = "https://example.com/";
  });
  await wait(500);
  assert.equal(
    await native(kai, (w) => w.webContents.executeJavaScript("document.title")),
    "Kai’s stream · -Sugar-",
  );
  await b.evaluate(() => document.querySelectorAll(".popRow button")[3].click());
  await closed(1);
  assert(await b.isVisible("#streams #second"));
  await kai.close().catch(() => {});
  await b.evaluate(() => {
    $("second").remove();
    $("streams").hidden = true;
  });
  // The sharer stops, so the window has nothing left to show.
  await a.click("#share");
  await closed();
  assert(await b.isHidden("#live"));
  assert(await b.isHidden("#streams"));
  assert(await native(b, (w) => w.isVisible()));
  console.log("Theme, tray, return, second stream and stream end passed");

  /* Chat */
  const say = async (p, text) => {
    await p.fill("#message", text);
    await p.press("#message", "Enter");
  };
  await say(a, "ready when you are");
  await b.waitForSelector("#posts article:has-text('ready when you are')");
  await b.fill("#message", "main draft");
  let chat = await pop(b, "#popChat");
  await chat.waitForSelector("article:has-text('ready when you are')");
  assert.equal(await b.getAttribute("#popChat", "aria-pressed"), "true");
  await until(
    () => chat.evaluate(() => document.activeElement.id === "message"),
    "message box focused",
  );
  await say(chat, "two minutes, getting water");
  await a.waitForSelector("article:has-text('getting water')");
  await b.waitForSelector("#posts article:has-text('getting water')");
  await chat.waitForSelector("article:has-text('getting water')");
  assert.equal(await chat.inputValue("#message"), "");
  assert.equal(await b.inputValue("#message"), "main draft");
  await say(a, "<b>no html</b> :gg:");
  await chat.waitForSelector("article .art.gif");
  assert.equal(await chat.locator("article b:text-is('no html')").count(), 0);
  // Reply, react, edit and delete, all inside the pop-out
  const first = "article:has-text('ready when you are')";
  await chat.hover(first);
  await chat.click(first + " >> [title=Reply]");
  assert((await chat.innerText("#replying")).includes("Mira"));
  await say(chat, "here now");
  await a.waitForSelector("article:has-text('here now') .quote");
  await chat.click(".quote");
  await chat.hover(first);
  await chat.click(first + " >> nth=0 >> [title=React]");
  await chat.click("#modal .cell:text-is('🔥') >> nth=0");
  await chat.waitForSelector(".reaction.mine");
  await a.click(".reaction");
  await chat.waitForSelector(".reaction:has-text('2')");
  assert(await b.evaluate(() => !$("modal").open));
  const own = "article:has-text('getting water')";
  await chat.hover(own);
  await chat.click(own + " >> [title=Edit]");
  await chat.fill("#content textarea", "one minute, getting water");
  await chat.click("#content button");
  await a.waitForSelector("article:has-text('one minute')");
  await chat.waitForSelector("article:has-text('one minute')");
  await chat.click("#library");
  // With a KLIPY key the picker opens on GIF search.
  await chat.click("#content .tabs button:text-is('GIFs & stickers')");
  await chat.waitForSelector("#content .bigGrid img");
  await shot(chat, "chat-library.png");
  await chat.click("#content .bigGrid button:has-text('hype')");
  assert.equal(await chat.inputValue("#message"), ":hype:");
  await chat.press("#message", "Enter");
  await a.waitForSelector("article img[alt=':hype:']");
  await chat.waitForSelector("article img[alt=':hype:']");
  await wait(300);
  await shot(chat, "chat.png");
  await shot(b, "main-chat.png");
  await a.hover("article:has-text('one minute')");
  await a.click("article:has-text('one minute') >> [title='Delete message']");
  await a.click("#content .danger");
  await chat.waitForSelector("article:has-text('one minute')", {
    state: "detached",
  });
  console.log("Chat both ways, replies, reactions, edits, GIFs, deletes passed");

  await native(b, (w) => w.setSize(900, 625));
  await b.waitForFunction(() => innerWidth === 900);
  assert(
    await b.evaluate(() => {
      const h = document.querySelector("main header");
      return h.scrollWidth <= h.clientWidth;
    }),
  );
  await shot(b, "main-900.png");

  /* Channels and unread marks */
  await chat.selectOption("#popChannel", "gaming");
  assert.equal(await b.evaluate(() => channel), "general");
  await a.click("#channels button:has-text('gaming')");
  const pending = (n) =>
    b.waitForFunction((n) => pendingPosts.size === n, n);
  await say(a, "seen in the window");
  await chat.waitForSelector("article:has-text('seen in the window')");
  await pending(0);
  await a.evaluate(() => {
    for (let i = 0; i < 25; i++) sendPost("gaming", "line " + i);
  });
  await chat.waitForSelector("article:has-text('line 24')");
  await pending(0);
  await chat.evaluate(() => (document.getElementById("feed").scrollTop = 0));
  await chat.waitForSelector("#popLatest");
  await say(a, "below the fold");
  await chat.waitForSelector("#popLatest:has-text('New messages')");
  await pending(1);
  await shot(chat, "chat-scrolled.png");
  await chat.click("#popLatest");
  await pending(0);
  await chat.waitForSelector("#popLatest", { state: "hidden" });
  await chat.click("#minWindow");
  await until(() => native(chat, (w) => w.isMinimized()), "chat minimized");
  await wait(200);
  await say(a, "while minimized");
  await pending(1);
  await wait(300);
  await pending(1);
  await b.click("#popChat");
  await pending(0);
  await say(a, "x");
  await a.click("#channels button:has-text('off-topic')");
  await say(a, "elsewhere");
  await chat.waitForSelector("#popChannel option:has-text('1 new')", {
    state: "attached",
  });
  assert(await b.isVisible("#channels .tagged, #channels button:has-text('1')"));

  /* Roles, channel changes and the hidden main window */
  const nova = await b.evaluate(() => me);
  const role = (value) =>
    a.evaluate((m) => api.send({ type: "role", ...m }), { key: nova, value });
  await chat.fill("#message", "half a thought");
  await role("Reader");
  await chat.waitForSelector("#message:disabled");
  assert.equal(await chat.locator("[title=Reply]").count(), 0);
  assert(await chat.isDisabled("#compose .primary"));
  await shot(chat, "chat-reader.png");
  await role("Member");
  await chat.waitForSelector("#message:not(:disabled)");
  assert.equal(await chat.inputValue("#message"), "half a thought");
  await native(chat, (w) => w.setSize(330, 360));
  await b.click("#hideWindow");
  await until(() => native(b, (w) => !w.isVisible()), "main hidden");
  await a.click("#channels button:has-text('gaming')");
  await say(a, "main is hidden");
  await chat.waitForSelector("article:has-text('main is hidden')");
  await shot(chat, "chat-small.png");
  await chat.press("#message", "Control+w").catch(() => {});
  await closed();
  await app.evaluate(({ app }) => app.emit("second-instance", {}, []));
  await b.click("#channels button:has-text('gaming')");
  assert.equal(await b.inputValue("#message"), "half a thought");
  assert.equal(await b.getAttribute("#popChat", "aria-pressed"), "false");
  console.log("Channels, unread marks, roles and drafts passed");

  /* Leaving, losing the connection, reloading and quitting */
  chat = await pop(b, "#popChat");
  await share();
  await b.hover("#streams figure");
  await pop(b, ".tilePop");
  await closed(2);
  await b.click("#exit");
  await b.waitForSelector("#home");
  await closed();
  await join();
  await b.click("#live .streamCard");
  await b.hover("#streams figure");
  await pop(b, ".tilePop");
  chat = await pop(b, "#popChat");
  await chat.fill("#message", "still typing");
  await a.click("#exit");
  await a.click("button:has-text('Stop server')");
  // The stream ends. The chat stays while Sugar tries to reconnect.
  await b.waitForSelector("#modal[open]:has-text('Retrying')");
  await closed(1);
  await chat.waitForSelector("#message:disabled");
  assert.equal(
    await chat.getAttribute("#message", "placeholder"),
    "Reconnecting…",
  );
  await a.click("#saved button");
  await a.waitForSelector("#room");
  await b.waitForSelector("#room", { timeout: 40000 });
  await chat.waitForSelector("#message:not(:disabled)");
  assert.equal(await chat.inputValue("#message"), "still typing");
  await say(chat, "back again");
  await a.waitForSelector("article:has-text('back again')");
  await chat.waitForSelector("article:has-text('back again')");
  await a.click("#exit");
  await a.click("button:has-text('Stop server')");
  await b.click("#modal button:has-text('Cancel')");
  await closed();
  await a.click("#saved button");
  await a.waitForSelector("#room");
  await join();
  await pop(b, "#popChat");
  await b.reload();
  await closed();
  await b.waitForSelector("#home");
  assert.equal(
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length),
    1,
  );
  await join();
  chat = await pop(b, "#popChat");
  await b.click("#hideWindow");
  const exit = new Promise((r) => app.process().once("exit", r));
  await chat.press("#message", "Control+q").catch(() => {});
  await Promise.race([
    exit,
    wait(10000).then(() => {
      throw Error("Quit timed out");
    }),
  ]);
  console.log("Leave, reconnect, cancel, reload and quit passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app.close().catch(() => {});
    for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true });
  });

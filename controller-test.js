globalThis.tr = require("./app/lang");
const { _electron } = require("playwright"),
  assert = require("node:assert");
const logic = require("./app/controller.js");
function pure() {
  const { deadZone, stickDirection, repeat, nearest } = logic;
  assert.equal(deadZone(0.15), 0);
  assert.equal(deadZone(-0.2), 0);
  assert(Math.abs(deadZone(-0.6) + 0.5) < 1e-9);
  assert.equal(deadZone(1), 1);
  assert.equal(deadZone(1.2), 1);

  assert.equal(stickDirection(0.4, 0), "");
  assert.equal(stickDirection(0.7, 0.2), "right");
  assert.equal(stickDirection(0, -1), "up");
  assert.equal(stickDirection(0.4, 0, "right"), "right");
  assert.equal(stickDirection(0.6, 0.7, "right"), "right");
  assert.equal(stickDirection(0.4, 0.9, "right"), "down");
  assert.equal(stickDirection(0.3, 0, "right"), "");

  const state = { dir: "" };
  const fired = [0, 16, 399, 400, 450, 510, 620].map((t) =>
    repeat(state, "down", t),
  );
  assert.deepEqual(fired, [1, 0, 0, 2, 0, 3, 4]);
  assert.equal(repeat(state, "", 630), 0);
  assert.equal(repeat(state, "down", 640), 1);
  assert.equal(repeat(state, "up", 650), 1);
  // A long pause must not cause a burst of moves.
  assert.equal(repeat(state, "up", 9000), 2);
  assert.equal(repeat(state, "up", 9001), 0);

  const at = (left, top, width = 40, height = 20, near = 2) => ({
    rect: { left, top, right: left + width, bottom: top + height },
    near,
  });
  const from = at(100, 100).rect;
  const around = [at(100, 60), at(100, 140), at(40, 100), at(160, 100)];
  assert.deepEqual(
    ["up", "down", "left", "right"].map((d) => nearest(from, around, d)),
    [0, 1, 2, 3],
  );
  assert.equal(nearest(from, [around[0]], "down"), -1);
  assert.equal(nearest(from, [], "up"), -1);
  // Aligned beats closer but diagonal, and the same panel beats another one.
  assert.equal(nearest(from, [at(150, 125), at(100, 180)], "down"), 1);
  assert.equal(
    nearest(from, [at(100, 125, 40, 20, 0), at(100, 300)], "down"),
    1,
  );
  // A small button on top of a video is reachable, and so is the video.
  const video = at(0, 0, 400, 300),
    pip = at(10, 10);
  assert.equal(nearest(video.rect, [pip], "up"), 0);
  assert.equal(nearest(pip.rect, [video], "down"), 0);
  // The panel's own header wins over a list beside it.
  assert.equal(
    nearest(from, [at(50, 60, 40, 20, 0), at(500, 20, 40, 20, 1)], "up"),
    1,
  );
  // Another panel far to the side is not "below".
  assert.equal(nearest(from, [at(700, 200, 40, 20, 0)], "down"), -1);
  console.log("Direction, repeat timing and dead zone logic passed");
}

const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, back: 8, start: 9 };
const D = { up: 12, down: 13, left: 14, right: 15 };
let app;
(async () => {
  pure();
  app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + "pad",
    ],
    timeout: 30000,
  });
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(20000);
  await p.waitForLoadState("load");
  p.on("pageerror", (e) => errors.push(e.message));
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(900, 625),
  );
  // A fake pad, and a hand-driven clock for the controller's own frame loop.
  await p.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window),
      caf = window.cancelAnimationFrame.bind(window);
    const t = (window.pad = {
      list: [null, null, null, null],
      focus: true,
      reads: 0,
      next: null,
      now: 1000,
      real: false,
    });
    window.requestAnimationFrame = (fn) => {
      if (fn.name !== "frame" || t.real) return raf(fn);
      t.next = fn;
      return -7;
    };
    window.cancelAnimationFrame = (id) => {
      if (id === -7) t.next = null;
      else caf(id);
    };
    navigator.getGamepads = () => (t.reads++, t.list);
    document.hasFocus = () => t.focus;
    t.tick = (ms = 16) => {
      t.now += ms;
      const fn = t.next;
      t.next = null;
      fn?.(t.now);
    };
    t.event = (type, gamepad) =>
      window.dispatchEvent(Object.assign(new Event(type), { gamepad }));
    t.plug = (mapping = "standard") => {
      const gamepad = {
        index: 0,
        connected: true,
        mapping,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({
          pressed: false,
          value: 0,
        })),
      };
      t.list = [gamepad, null, null, null];
      t.event("gamepadconnected", gamepad);
    };
    t.set = (i, on) => (t.list[0].buttons[i] = { pressed: on, value: +on });
    t.tap = (i) => {
      t.set(i, true);
      t.tick();
      t.set(i, false);
      t.tick();
    };
    t.at = () => {
      const e = document.activeElement;
      return e.id || e.title || e.dataset.room || e.textContent;
    };
    // Every visible control must be found by moving alone.
    t.lost = (first) => {
      const area = $("modal").open ? $("modal") : document.body;
      const all = [
        ...area.querySelectorAll(
          "button,input,select,textarea,video,[tabindex]",
        ),
      ].filter(
        (e) =>
          !e.disabled &&
          // Dividers need a mouse or keyboard. Panels can still be hidden or moved.
          !e.closest("#windowControls, [role=separator]") &&
          e.checkVisibility() &&
          e.getBoundingClientRect().width,
      );
      const seen = new Set([first]),
        queue = [first];
      while (queue.length) {
        const from = queue.shift();
        for (const i of [12, 13, 14, 15]) {
          if (i > 13 && from.matches("select,[type=range]")) continue;
          from.focus();
          t.tap(i);
          const e = document.activeElement;
          if (!seen.has(e)) {
            seen.add(e);
            queue.push(e);
          }
        }
      }
      return all
        .filter((e) => !seen.has(e))
        .map((e) => e.id || e.title || e.textContent);
    };
  });
  const tap = (i) => p.evaluate((i) => pad.tap(i), i),
    at = () => p.evaluate(() => pad.at()),
    set = (i, on) => p.evaluate(([i, on]) => pad.set(i, on), [i, on]),
    tick = (ms) => p.evaluate((ms) => pad.tick(ms), ms),
    open = () => p.evaluate(() => $("modal").open && $("heading").textContent),
    focus = (id) => p.evaluate((id) => $(id).focus(), id),
    mode = () =>
      p.evaluate(() =>
        document.documentElement.classList.contains("controller"),
      );

  // No pad, or one with an unknown layout: nothing runs.
  await p.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    pad.plug("");
  });
  assert.deepEqual(await p.evaluate(() => [pad.reads, pad.next]), [0, null]);

  // Home screen.
  await p.evaluate(() => {
    pad.plug();
    pad.tick();
  });
  assert.match(await p.innerText("#toast"), /Controller connected/);
  assert.equal(await mode(), false);
  await tap(D.down);
  assert.equal(await mode(), true);
  assert.notEqual(await at(), "");
  assert.deepEqual(
    await p.evaluate(() => pad.lost($("nickname"))),
    [],
    "home reachable",
  );
  await p.fill("#nickname", "Mira");
  assert.equal(await mode(), true);
  await p.press("#nickname", "End");
  assert.equal(await mode(), false, "keyboard leaves controller mode");
  await p.fill("#port", process.env.PORT || "47941");
  await p.fill("#title", "Couch");
  await focus("start");
  await tap(B.a);
  assert.equal(await p.isVisible("#room"), false, "first A only shows focus");
  await tap(B.a);
  await p.waitForSelector("#room");
  await p.waitForFunction(() => users.length === 1);

  // Moves, edges, B, channels.
  assert.equal(await at(), "message");
  await tap(D.left);
  assert.equal(await at(), "library");
  await tap(D.down);
  assert.equal(await at(), "library", "stops at the edge");
  await tap(B.b);
  assert.equal(await at(), "general");
  await tap(D.down);
  assert.equal(await at(), "gaming");
  await tap(B.a);
  assert.equal(await p.innerText("#channel"), "gaming");
  await tap(B.rb);
  assert.equal(await p.innerText("#channel"), "off-topic");
  await tap(B.rb);
  assert.equal(await p.innerText("#channel"), "general");
  await tap(B.lb);
  assert.equal(await p.innerText("#channel"), "off-topic");
  await tap(B.rb);
  // The left stick does the same, with a dead zone and a delayed repeat.
  await tap(B.b);
  await p.evaluate(() => ((pad.list[0].axes[1] = 0.3), pad.tick()));
  assert.equal(await at(), "general");
  await p.evaluate(() => ((pad.list[0].axes[1] = 1), pad.tick()));
  assert.equal(await at(), "gaming");
  await tick(300);
  assert.equal(await at(), "gaming");
  await tick(120);
  assert.match(await at(), /^off-topic/);
  await p.evaluate(() => ((pad.list[0].axes[1] = 0), pad.tick()));

  // Quick replies are inserted, and only a second press sends them.
  await focus("message");
  await tap(B.a);
  assert.equal(await open(), "Quick replies");
  assert.equal(await at(), "On my way");
  await tap(D.right);
  assert.equal(await at(), "brb");
  await p.screenshot({ path: "tmp0-pad-replies.png" });
  await tap(B.a);
  assert.equal(await open(), false);
  assert.equal(await p.inputValue("#message"), "brb");
  assert.equal(await at(), "Send");
  assert.equal(await p.locator("article").count(), 0);
  await tap(B.a);
  await p.waitForSelector("article");
  assert.equal(await p.inputValue("#message"), "");
  await p.evaluate(() => {
    for (let i = 0; i < 25; i++)
      api.send({
        type: "chat",
        channel,
        id: crypto.randomUUID(),
        text: "Line " + i,
        direct: [],
      });
  });
  await p.waitForFunction(() => $("posts").children.length === 26);

  // Hover-only message tools appear, and B clears the reply.
  await focus("message");
  await tap(D.up);
  assert(await p.evaluate(() => $("feed").contains(document.activeElement)));
  await p.waitForFunction(
    () =>
      getComputedStyle(document.activeElement.parentElement).opacity === "1",
  );
  await p.screenshot({ path: "tmp0-pad-room.png" });
  await p.evaluate(() =>
    document.activeElement.parentElement.firstElementChild.focus(),
  );
  await tap(B.a);
  assert(await p.isVisible("#replying"));
  await tap(B.b);
  assert(!(await p.isVisible("#replying")));
  assert.equal(await at(), "message");
  // Focus survives a list being rebuilt.
  await p.evaluate(() => {
    $("members").firstElementChild.focus();
    pad.tick();
    roster();
    pad.tick();
  });
  assert(
    await p.evaluate(
      () => document.activeElement === $("members").firstElementChild,
    ),
  );

  // Right stick scrolls the feed.
  await focus("message");
  const scrolled = await p.evaluate(() => {
    const before = $("feed").scrollTop;
    pad.list[0].axes[3] = -1;
    for (let i = 0; i < 20; i++) pad.tick();
    pad.list[0].axes[3] = 0;
    pad.tick();
    return before - $("feed").scrollTop;
  });
  assert(scrolled > 200, "scrolled " + scrolled);
  assert.deepEqual(await p.evaluate(() => pad.lost($("message"))), []);

  // Dialogs keep focus inside. B closes and focus returns.
  await focus("message");
  await tap(B.y);
  assert.equal(await open(), "Emoji");
  for (const i of [D.up, D.up, D.up, D.left, D.left, D.up, D.right, B.lb]) {
    await tap(i);
    assert(await p.evaluate(() => $("modal").contains(document.activeElement)));
  }
  await tap(B.b);
  assert.equal(await open(), false);
  assert.equal(await at(), "message");
  await tap(B.back);
  assert.equal(await open(), "Controller");
  await p.waitForTimeout(250);
  await p.screenshot({ path: "tmp0-pad-help.png" });
  await tap(B.start);
  assert.equal(await open(), "Controller", "Start never replaces a dialog");
  await tap(B.b);
  // Stop hosting still asks first.
  await focus("exit");
  await tap(B.a);
  assert.equal(await open(), "Stop hosting?");
  assert(await p.isVisible("#room"));
  await tap(B.b);
  assert.equal(await at(), "exit");

  // Settings: slider, select, checkbox and every tab reachable.
  await tap(B.start);
  assert.equal(await open(), "Settings");
  await p.evaluate(() => {
    window.heard = [];
    $("content").addEventListener("input", (e) => heard.push(e.target.id));
    $("content").addEventListener("change", (e) => heard.push(e.target.id));
  });
  await focus("gain");
  await tap(D.right);
  await tap(D.right);
  await tap(D.left);
  assert.equal(await p.inputValue("#gain"), "101");
  assert.equal(await at(), "gain");
  assert(await p.evaluate(() => heard.includes("gain")));
  assert.equal(
    await p.evaluate(() => $("gain").previousSibling.textContent),
    "101%",
  );
  await p.waitForTimeout(250);
  await p.screenshot({ path: "tmp0-pad-settings.png" });
  await focus("mode");
  await tap(D.left);
  assert.equal(await p.inputValue("#mode"), "Open", "select stops at the end");
  await tap(D.right);
  assert.equal(await p.inputValue("#mode"), "Hold");
  assert.equal(
    await p.isEnabled("#key"),
    true,
    "change event reached the page",
  );
  await focus("joinMuted");
  await tap(B.a);
  assert.equal(await p.isChecked("#joinMuted"), true);
  await tap(B.a);
  for (const tab of [
    "Voice & audio",
    "Screen sharing",
    "Network & updates",
    "Appearance",
  ])
    assert.deepEqual(
      await p.evaluate((tab) => {
        const b = [...document.querySelectorAll(".tabs button")].find(
          (b) => b.textContent === tab,
        );
        b.focus();
        pad.tap(0);
        for (const e of $("content").querySelectorAll("details"))
          if (e.checkVisibility()) e.open = true;
        const values = [...$("content").querySelectorAll("select,input")].map(
          (e) => e.value,
        );
        const lost = pad.lost(b);
        const after = [...$("content").querySelectorAll("select,input")].map(
          (e) => e.value,
        );
        return [lost, JSON.stringify(values) === JSON.stringify(after)];
      }, tab),
      [[], true],
      tab,
    );
  await focus("controllerSwap");
  await p.waitForTimeout(250);
  await p.screenshot({ path: "tmp0-pad-appearance.png" });
  await focus("save");
  await tap(B.a);
  await p.waitForFunction(() => !$("modal").open && prefs.mode === "Hold");

  // Voice: X without a room, push-to-talk on LT and on the talk button.
  await tap(B.x);
  assert.match(await p.innerText("#toast"), /Join a voice room/);
  await p.evaluate(() => document.querySelector("[data-room]").focus());
  await tap(B.a);
  await p.waitForFunction(() => mic);
  const live = () => p.evaluate(() => mic.getAudioTracks()[0].enabled);
  assert.equal(await live(), false);
  await set(B.lt, true);
  await tick();
  assert.equal(await live(), true);
  await set(B.lt, false);
  await tick();
  assert.equal(await live(), false);
  await set(B.lt, true);
  await tick();
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  assert.equal(await live(), false, "released on blur");
  assert.equal(await p.evaluate(() => pad.next), null);
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await tick();
  await tick();
  assert.equal(await live(), false, "still held after refocus");
  // Readings from the first moment after coming back do not count.
  await p.waitForTimeout(150);
  await set(B.lt, false);
  await tick();
  await set(B.lt, true);
  await tick();
  assert.equal(await live(), true);
  await p.evaluate(() => pad.event("gamepaddisconnected", pad.list[0]));
  assert.equal(await live(), false, "released on disconnect");
  assert.equal(await mode(), false);
  await p.evaluate(() => {
    pad.plug();
    pad.tick();
  });
  await set(B.lt, true);
  await tick();
  assert.equal(await live(), true);
  // Losing focus without a blur event also releases, on the next frame.
  await p.evaluate(() => ((pad.focus = false), pad.tick()));
  assert.equal(await live(), false);
  await p.evaluate(() => {
    pad.focus = true;
    pad.set(6, false);
    window.dispatchEvent(new Event("focus"));
    pad.tick();
  });
  await focus("talk");
  await tap(D.left);
  await focus("talk");
  await set(B.a, true);
  await tick();
  assert.equal(await live(), true);
  await set(B.a, false);
  await tick();
  assert.equal(await live(), false);
  await tap(B.x);
  assert.equal(await p.evaluate(() => muted), true);
  await tap(B.x);
  assert.equal(await p.evaluate(() => muted), false);

  // An unfocused window ignores everything, also right after coming back.
  await focus("message");
  await p.evaluate(() => {
    pad.focus = false;
    window.dispatchEvent(new Event("blur"));
    pad.before = pad.reads;
    pad.set(9, true);
    pad.tick();
    window.dispatchEvent(new Event("focus"));
    pad.tick();
  });
  assert.equal(await open(), false);
  assert(await p.evaluate(() => pad.reads === pad.before && !pad.next));
  await p.evaluate(() => {
    pad.focus = true;
    pad.set(13, true);
    window.dispatchEvent(new Event("focus"));
    pad.tick();
    pad.tick(900);
    pad.tick(900);
  });
  assert.equal(await open(), false, "held Start ignored");
  assert.equal(await at(), "message", "held direction ignored");
  await p.waitForTimeout(150);
  await p.evaluate(() => {
    pad.set(9, false);
    pad.set(13, false);
    pad.tick();
    pad.tap(9);
  });
  assert.equal(await open(), "Settings");
  await tap(B.b);

  // A camera tile: hover-only button, full screen with A, B leaves it.
  // GitHub's Macs never finish entering full screen, so a stand-in is used there.
  if (process.platform === "darwin")
    await p.evaluate(() => {
      let full = null;
      Object.defineProperty(document, "fullscreenElement", { get: () => full });
      Element.prototype.requestFullscreen = async function () {
        full = this;
      };
      document.exitFullscreen = async () => {
        full = null;
      };
    });
  await p.evaluate(() => cameraOn());
  await p.waitForFunction(
    () => document.querySelector("figure video")?.videoWidth > 0,
  );
  await p.evaluate(() => {
    $("gaming").focus();
    pad.tap(13);
  });
  assert.deepEqual(
    await p.evaluate(() => pad.lost($("message"))),
    [],
    "stream tile reachable",
  );
  await p.evaluate(() => {
    document.querySelector(".pip").focus();
    pad.tap(13);
  });
  assert.equal(await p.evaluate(() => document.activeElement.tagName), "VIDEO");
  await tap(B.a);
  await p.waitForFunction(() => document.fullscreenElement);
  await p.evaluate(() => {
    for (const i of [12, 14, 13, 15]) pad.tap(i);
  });
  assert(
    await p.evaluate(() =>
      document.fullscreenElement.contains(document.activeElement),
    ),
  );
  await p.evaluate(() => document.querySelector(".pip").focus());
  assert.equal(
    await p.evaluate(
      () => getComputedStyle(document.querySelector(".pip")).opacity,
    ),
    "1",
  );
  await tap(B.b);
  await p.waitForFunction(() => !document.fullscreenElement);

  // Other looks.
  for (const [change, name] of [
    [{ gamingMode: true }, "gaming"],
    [{ gamingMode: false, baseColor: "#120e13", accent: "#ff4056" }, "evil"],
  ]) {
    await p.evaluate((change) => {
      Object.assign(prefs, change);
      applyLook(prefs);
      document.querySelector("[data-room]").focus();
    }, change);
    assert.deepEqual(await p.evaluate(() => pad.lost($("message"))), [], name);
    await focus("sounds");
    await tap(D.up);
    await p.waitForTimeout(250);
    await p.screenshot({ path: "tmp0-pad-" + name + ".png" });
  }

  // A and B swapped.
  await p.evaluate(() => (prefs.controllerSwap = true));
  await focus("options");
  await tap(B.b);
  assert.equal(await open(), "Settings");
  await tap(B.a);
  assert.equal(await open(), false);
  await p.evaluate(() => (prefs.controllerSwap = false));

  // The mouse ends controller mode.
  assert.equal(await mode(), true);
  await p.mouse.move(300, 300);
  await p.mouse.move(320, 320);
  assert.equal(await mode(), false);

  // Real frames, then the setting turned off and on again.
  await p.evaluate(() => {
    window.dispatchEvent(new Event("blur"));
    pad.real = true;
    window.dispatchEvent(new Event("focus"));
  });
  await p.waitForTimeout(150);
  await focus("message");
  await set(D.left, true);
  await p.waitForFunction(() => pad.at() !== "message");
  await set(D.left, false);
  await p.click("#options");
  await p.getByText("Appearance", { exact: true }).click();
  await p.uncheck("#controller");
  await p.click("#save");
  await p.waitForFunction(() => !$("modal").open && !prefs.controller);
  await p.waitForTimeout(100);
  const reads = await p.evaluate(() => pad.reads);
  await set(B.start, true);
  await p.waitForTimeout(200);
  assert.equal(
    await p.evaluate(() => pad.reads),
    reads,
    "off means no polling",
  );
  assert.equal(await open(), false);
  await set(B.start, false);
  await p.click("#options");
  await p.getByText("Appearance", { exact: true }).click();
  await p.check("#controller");
  await p.click("#save");
  await p.waitForFunction((n) => pad.reads > n + 3, reads);
  await p.click("#options");
  await p.click("#reset");
  assert.equal(await p.isChecked("#controller"), true);
  assert.equal(await p.isChecked("#controllerSwap"), false);
  assert.deepEqual(errors, []);
  console.log(
    "Moves, dialogs, channels, sliders, push-to-talk, focus loss, full screen and settings passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => app?.close());

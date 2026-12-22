const { _electron } = require("playwright"),
  assert = require("node:assert"),
  { execFileSync } = require("node:child_process");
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
const near = (a, b, by = 2) =>
  assert(Math.abs(a - b) <= by, a + " is not close to " + b);
// Real pointer events of the test desktop, where they are available. Only
// these show whether Electron's window drag regions swallow a press.
let native = process.platform === "linux";
try {
  execFileSync("xdotool", ["version"]);
} catch {
  native = false;
}
(async () => {
  const p = await open(1),
    app = apps[0];
  const win = (name, ...args) =>
    app.evaluate(
      ({ BrowserWindow }, [name, args]) =>
        BrowserWindow.getAllWindows()[0][name](...args),
      [name, args],
    );
  const size = async (w, h) => {
    await win("setContentSize", w, h);
    await p.waitForFunction(
      ([w, h]) => innerWidth === w && innerHeight === h,
      [w, h],
    );
    await p.waitForTimeout(250);
  };
  const box = (s) =>
    p.evaluate((s) => {
      const { x, y, width, height, right, bottom } = document
        .querySelector(s)
        .getBoundingClientRect();
      return { x, y, width, height, right, bottom };
    }, s);
  const width = async (s) => (await box(s)).width;
  const settled = () =>
    p.waitForFunction(() => !document.getAnimations().length);
  const still = () => p.waitForTimeout(200);
  async function press(x, y) {
    if (!native) return p.mouse.click(x, y);
    const at = await win("getContentBounds");
    xdo("mousemove", at.x + x, at.y + y);
    xdo("click", 1);
  }
  const xdo = (...args) =>
    execFileSync(
      "xdotool",
      args.map((a) => (typeof a === "number" ? "" + Math.round(a) : a)),
    );
  async function drag(from, to, { real = false, escape = false } = {}) {
    const steps = 6;
    if (real && native) {
      const at = await win("getContentBounds");
      const go = (x, y) => xdo("mousemove", at.x + x, at.y + y);
      go(from[0], from[1]);
      xdo("mousedown", 1);
      for (let i = 1; i <= steps; i++) {
        go(
          from[0] + ((to[0] - from[0]) * i) / steps,
          from[1] + ((to[1] - from[1]) * i) / steps,
        );
        await p.waitForTimeout(25);
      }
      xdo("mouseup", 1);
      const after = await win("getContentBounds");
      assert.deepEqual([after.x, after.y], [at.x, at.y], "The window moved");
      return still();
    }
    await p.mouse.move(...from);
    await p.mouse.down();
    await p.mouse.move(...to, { steps });
    if (escape) {
      await p.keyboard.press("Escape");
      await p.mouse.move(to[0] + 5, to[1]);
    }
    await p.mouse.up();
    await still();
  }
  const middle = (b) => [b.x + b.width / 2, b.y + b.height / 2];
  async function pull(id, dx, dy, how) {
    const [x, y] = middle(await box(id));
    await drag([x, y], [x + dx, y + dy], how);
  }
  const shot = (name) => p.screenshot({ path: name + ".png" });
  // Nothing may lie under the window buttons, and each of them must work.
  async function controls(name) {
    // Another test window must not cover this one.
    await win("moveTop");
    await win("focus");
    await still();
    const hit = await p.evaluate(() => {
      const c = $("windowControls").getBoundingClientRect(),
        found = [];
      const text = document.createTreeWalker($("room"), NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const over = (r) =>
        r.width > 1 &&
        r.height > 1 &&
        r.right > c.left &&
        r.left < c.right &&
        r.bottom > c.top &&
        r.top < c.bottom;
      while (text.nextNode()) {
        if (!text.currentNode.parentElement.closest("header")) continue;
        range.selectNodeContents(text.currentNode);
        if (over(range.getBoundingClientRect()))
          found.push(text.currentNode.data.trim());
      }
      for (const e of $("room").querySelectorAll(
        "header :is(button, input, img)",
      ))
        if (over(e.getBoundingClientRect())) found.push(e.id || e.outerHTML);
      return found.filter(Boolean);
    });
    assert.equal(hit.join(), "", name + ": under the window buttons: " + hit);
    await press(...middle(await box("#maxWindow")));
    await p.waitForSelector("#maxWindow.restoring");
    await still();
    await press(...middle(await box("#maxWindow")));
    await p.waitForSelector("#maxWindow:not(.restoring)");
    await still();
    await press(...middle(await box("#minWindow")));
    const hidden = async (want) => {
      for (let i = 0; i < 50; i++) {
        if ((await win("isVisible")) !== want) return;
        await new Promise((r) => setTimeout(r, 60));
      }
      throw Error(name + ": window visibility");
    };
    await hidden(true);
    await app.evaluate(({ app }) => app.emit("second-instance", {}, []));
    await hidden(false);
    await p.bringToFront();
    await still();
  }
  const fits = async () =>
    assert.deepEqual(
      await p.evaluate(() =>
        [
          "#room",
          "#room nav header",
          "#room nav .tools",
          "#room main > header",
          "#room aside header",
          "#compose",
        ].filter((s) => {
          const e = document.querySelector(s);
          return e.offsetParent && e.scrollWidth > e.clientWidth + 1;
        }),
      ),
      [],
    );

  // A corrupt layout must not break startup.
  for (const bad of [
    "{nope",
    "null",
    '"left"',
    "[1]",
    '{"nav":"up","aside":7,"noNav":"yes","dock":null,"navW":"9","asideW":-50,"streamH":1e999,"streamW":{}}',
  ]) {
    await p.evaluate((v) => (localStorage.sugarLayout = v), bad);
    await p.reload();
    await p.waitForSelector("#setupOptions");
    assert.equal(await p.evaluate(() => roomLayout.changed()), false, bad);
  }
  await p.evaluate(
    () => (localStorage.sugarLayout = '{"navW":99999,"asideW":3}'),
  );
  await p.reload();
  await p.fill("#nickname", "Mira");
  await p.fill("#title", "Night Shift");
  await p.fill("#port", "47932");
  await p.click("#start");
  await p.waitForSelector("#room");
  await size(1210, 800);
  assert.equal(await width("nav"), 420);
  assert.equal(await width("aside"), 175);
  await p.evaluate(() => roomLayout.reset());
  await settled();
  assert.equal(await width("nav"), 235);
  assert.equal(await width("aside"), 218);
  console.log("Corrupt and extreme saved layouts passed");

  await p.evaluate(() => {
    for (let i = 0; i < 40; i++)
      for (const channel of ["general", "gaming"])
        api.send({
          type: "chat",
          channel,
          id: crypto.randomUUID(),
          text:
            "Message " +
            i +
            " about tonight's plan, " +
            "and more ".repeat(i % 9),
        });
  });
  await p.waitForFunction(() => posts.length === 80);
  await p.evaluate(() => bottom());
  await still();

  // Resizing. The top of a divider lies next to the window's drag region.
  const line = await box("#navDivider");
  await drag([line.x + 3, 30], [line.x + 83, 60], { real: true });
  near(await width("nav"), 315);
  assert.equal(
    await p.getAttribute("#navDivider", "aria-valuenow"),
    "" + (await width("nav")),
  );
  assert(
    await p.evaluate(() => {
      const f = $("feed");
      return f.scrollHeight - f.scrollTop - f.clientHeight < 3;
    }),
    "The newest message stays in view",
  );
  await pull("#asideDivider", -60, 40, { real: true });
  near(await width("aside"), 278);
  await pull("#asideDivider", -900, 0);
  near(await width("aside"), 420);
  await pull("#asideDivider", 900, 0);
  near(await width("aside"), 175);
  await pull("#navDivider", 70, 0, { escape: true });
  near(await width("nav"), 315);
  await p.dblclick("#navDivider");
  assert.equal(await width("nav"), 235);
  await p.focus("#navDivider");
  await p.keyboard.press("ArrowRight");
  assert.equal(await width("nav"), 251);
  await p.keyboard.press("ArrowLeft");
  await p.keyboard.press("ArrowLeft");
  assert.equal(await width("nav"), 219);
  await p.keyboard.press("Home");
  assert.equal(await width("nav"), 196);
  await fits();
  await p.keyboard.press("End");
  assert.equal(await width("nav"), 420);
  assert.deepEqual(
    await p.evaluate(() => {
      const d = $("navDivider");
      return [
        "role",
        "aria-orientation",
        "aria-valuemin",
        "aria-valuemax",
        "aria-valuenow",
        "aria-controls",
      ].map((a) => d.getAttribute(a));
    }),
    ["separator", "vertical", "196", "420", "420", "navPanel"],
  );
  await p.focus("#asideDivider");
  await p.keyboard.press("ArrowLeft");
  assert.equal(await width("aside"), 191);
  console.log("Divider drag, Escape, double-click and keyboard passed");

  // A small window squeezes panels and gives the size back later.
  await size(900, 625);
  near(await width("main"), 440);
  assert.equal(await width("aside"), 175);
  await fits();
  await shot("small-wide-panels");
  await p.mouse.click(...middle(await box("#navDivider")));
  await size(1210, 800);
  assert.equal(await width("nav"), 420);
  assert.equal(await width("aside"), 191);
  await p.reload();
  await p.fill("#nickname", "Mira");
  await p.click("#saved button");
  await p.waitForSelector("#room");
  await p.waitForFunction(() => posts.length === 80);
  assert.equal(await width("nav"), 420);
  assert.equal(await width("aside"), 191);
  await p.evaluate(() => roomLayout.reset());
  console.log("Window resizing and reload passed");

  // Every arrangement, at both sizes, with the window buttons.
  const grab = async (id, x) => {
    await settled();
    await drag(middle(await box(id)), [x, 120], { real: true });
    await settled();
  };
  const order = async () =>
    (await settled()) &&
    p.evaluate(() =>
      ["nav", "main", "aside"]
        .map((s) => document.querySelector("#room " + s))
        .filter((e) => e.offsetWidth)
        .sort(
          (a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x,
        )
        .map((e) => e.tagName.toLowerCase())
        .join(" "),
    );
  await settled();
  await fits();
  await controls("default");
  const spin = await box("#asideGrip");
  await p.mouse.move(...middle(spin));
  await p.mouse.down();
  await p.mouse.move(300, 200, { steps: 5 });
  assert(await p.isVisible("#dropSide.left"));
  await shot("dragging");
  await p.keyboard.press("Escape");
  await p.mouse.up();
  assert(await p.isHidden("#dropSide"));
  assert.equal(await order(), "nav main aside");
  await grab("#asideGrip", 200);
  assert.equal(await order(), "nav aside main");
  await fits();
  await controls("both left");
  await shot("both-left");
  await grab("#navGrip", 1000);
  assert.equal(await order(), "aside main nav");
  await fits();
  await controls("swapped");
  await shot("swapped");
  await size(900, 625);
  await fits();
  await controls("swapped, small");
  await shot("swapped-small");
  await pull("#navDivider", -30, 0, { real: true });
  near(await width("nav"), 235);
  await p.focus("#asideGrip");
  await p.keyboard.press("Enter");
  await settled();
  assert.equal(await order(), "main aside nav");
  await fits();
  await controls("both right, small");
  await p.focus("#asideDivider");
  await p.keyboard.press("Enter");
  assert.equal(await order(), "main nav");
  assert.equal(
    await p.evaluate(() => document.activeElement.id),
    "asideToggle",
  );
  await settled();
  await press(...middle(await box("#navToggle")));
  await p.waitForSelector("nav", { state: "hidden" });
  await settled();
  assert.equal(await order(), "main");
  await fits();
  await controls("both collapsed, small");
  await shot("collapsed-small");
  await p.reload();
  await p.fill("#nickname", "Mira");
  await p.click("#saved button");
  await p.waitForSelector("#room");
  assert.equal(await order(), "main");
  await p.click("#navToggle");
  await p.click("#asideToggle");
  assert.equal(await order(), "main aside nav");
  await p.click("#gaming");
  await p.click("#focusMode");
  assert.equal(await order(), "main nav");
  assert(await p.isHidden("#asideToggle"));
  await controls("gaming mode");
  await p.click("#gaming");
  await p.click("#focusMode");
  assert.equal(await order(), "main aside nav");
  await p.click("#options");
  await p.getByText("Appearance", { exact: true }).click();
  await p.locator("#resetLayout").scrollIntoViewIfNeeded();
  await shot("settings");
  await p.click("#resetLayout");
  assert.equal(await order(), "nav main aside");
  await p.click("#resetLayout");
  assert.equal(await order(), "main aside nav");
  await p.click("#resetLayout");
  await p.click("#save");
  await p.waitForSelector("#modal", { state: "hidden" });
  assert.equal(await order(), "nav main aside");
  console.log(
    "Moving, collapsing, gaming mode, reset and window buttons passed",
  );

  // Streams
  await size(1210, 800);
  await p.waitForFunction(() => !$("maxWindow").matches(".restoring"));
  await p.evaluate(() => cameraOn());
  await p.waitForFunction(
    () => document.querySelector("#streams video")?.videoWidth > 0,
  );
  const high = (await box("#streams")).height;
  await pull("#streamsDivider", 0, 80, { real: true });
  near((await box("#streams")).height, high + 80);
  await pull("#streamsDivider", 0, 700);
  near((await box("#feed")).height, 150, 3);
  await pull("#streamsDivider", 0, -160);
  const chosen = (await box("#streams")).height;
  await size(1210, 625);
  assert((await box("#feed")).height >= 149);
  assert((await box("#compose")).bottom <= 625);
  await size(1210, 800);
  near((await box("#streams")).height, chosen);
  assert(
    await p.evaluate(() => {
      const f = $("feed");
      return f.scrollHeight - f.scrollTop - f.clientHeight < 3;
    }),
    "Still at the newest message",
  );
  await p.focus("#streamsDivider");
  await p.keyboard.press("ArrowUp");
  near((await box("#streams")).height, chosen - 16);
  await p.keyboard.press("Home");
  near((await box("#streams")).height, 120);
  await p.dblclick("#streamsDivider");
  near((await box("#streams")).height, high);
  await shot("streams-above");
  await p.click("#dockStreams");
  await still();
  let s = await box("#streams"),
    f = await box("#feed");
  near(s.x, f.right);
  near(s.bottom, 800);
  await pull("#streamsDivider", -60, 30, { real: true });
  near(await width("#streams"), s.width + 60);
  assert((await width("#feed")) >= 299);
  await p.evaluate(() => {
    for (let i = 0; i < 2; i++) {
      const fig = document.querySelector("#streams figure").cloneNode(true);
      fig.id = "fake" + i;
      fig.querySelector("video").srcObject = localCam.webcam
        ? new MediaStream([localCam.webcam])
        : null;
      fig.querySelector("video").play();
      $("streams").append(fig);
    }
  });
  await still();
  await shot("streams-beside");
  await p.click("#streams figure:first-child .tileLarge", { force: true });
  await still();
  assert((await box("#streams .large")).width >= (await width("#streams")) - 3);
  await shot("streams-beside-large");
  await p.evaluate(() => {
    $("fake0").remove();
    $("fake1").remove();
  });
  // Too narrow for both: streams go back above until there is room.
  await size(900, 625);
  await pull("#navDivider", 100, 0);
  assert((await box("#streams")).bottom <= (await box("#feed")).y + 1);
  await fits();
  await p.dblclick("#navDivider");
  await still();
  near((await box("#streams")).x, (await box("#feed")).right);
  assert((await width("#feed")) >= 299);
  await fits();
  assert((await width("#message")) > 90, "Room to type");
  assert(
    await p.evaluate(
      () => $("message").scrollHeight <= $("message").offsetHeight,
    ),
  );
  await shot("beside-small");
  await size(1210, 800);
  await p.click("#asideToggle");
  await settled();
  await controls("streams beside, members hidden");
  await p.click("#asideToggle");
  // A video fills the screen and comes back to the same place.
  const before = await box("#streams");
  await p.click("#streams video");
  await p.waitForFunction(() => document.fullscreenElement);
  await still();
  const full = await p.evaluate(() => [
    document.fullscreenElement.offsetWidth,
    innerWidth,
  ]);
  assert.equal(full[0], full[1]);
  await p.evaluate(() => document.exitFullscreen());
  await p.waitForFunction(
    () => !document.fullscreenElement && innerWidth === 1210,
  );
  await still();
  assert.deepEqual(await box("#streams"), before);
  await p.click("#dockStreams");
  await p.evaluate(() => cameraOff());
  await p.waitForSelector("#streamsDivider", { state: "hidden" });
  console.log("Stream height, docking, small window and full screen passed");

  // Channels
  const moves = () =>
    p.evaluate(
      () =>
        document.getAnimations().filter((a) => a.effect.target.id === "posts")
          .length,
    );
  await p.click("#channels button:nth-child(1)");
  await settled();
  await p.fill("#message", "unsent draft");
  const slide = await p.evaluate(() => {
    const t = performance.now();
    document.querySelectorAll("#channels button")[1].click();
    const spent = performance.now() - t,
      list = document.getAnimations();
    const y = (id) =>
      list.find((a) => a.effect.target.id === id)?.effect.getKeyframes()[0]
        .transform;
    const bar = list.find((a) => a.effect.pseudoElement === "::before");
    const result = {
      down: y("posts"),
      bar: bar?.effect.getKeyframes()[0].transform,
      time: Math.max(
        ...list
          .filter((a) => a.effect.target.id === "posts")
          .map((a) => a.effect.getTiming().duration),
      ),
      focus: document.activeElement.id,
      spent,
    };
    // Rebuilding the page must not start it again.
    render(true);
    tabs();
    result.rises = document
      .getAnimations()
      .filter((a) => a.animationName === "rise").length;
    result.again = document
      .getAnimations()
      .filter((a) => a.effect.target.id === "posts").length;
    return result;
  });
  assert.equal(slide.down, "translateY(12px)");
  assert(/translateY\(-\d/.test(slide.bar), slide.bar);
  assert(slide.time < 180);
  assert.equal(slide.focus, "message");
  assert.equal(slide.again, 1);
  assert.equal(slide.rises, 0);
  await settled();
  assert(
    await p.evaluate(() => {
      const f = $("feed");
      return f.scrollHeight - f.scrollTop - f.clientHeight < 3;
    }),
    "Opens at the newest message",
  );
  const place = await p.evaluate(async () => {
    $("feed").scrollTop = 200;
    await new Promise((ok) => setTimeout(ok, 60));
    render(true);
    return $("feed").scrollTop;
  });
  assert.equal(place, 200);
  await p.click("#channels button:nth-child(2)");
  assert.equal(await moves(), 0, "Same channel");
  // Typing goes through at once while the next channel slides in.
  await p.evaluate(() =>
    document.querySelectorAll("#channels button")[0].click(),
  );
  await p.keyboard.type("!");
  assert.equal(await p.inputValue("#message"), "unsent draft!");
  assert.equal(
    await p.evaluate(() => {
      select("gaming");
      select("off-topic");
      select("general");
      return document
        .getAnimations()
        .filter((a) => a.effect.target.id === "posts").length;
    }),
    1,
  );
  // An unread jump lands on the message, not 12 pixels off.
  const off = await p.evaluate(async () => {
    const m = posts.filter((x) => x.channel === "gaming")[10];
    pendingPosts.add(keyOf(m));
    select("gaming");
    const row = [...$("posts").children].find(
      (a) => a.dataset.post === keyOf(m),
    );
    await Promise.all(
      $("posts")
        .getAnimations()
        .map((a) => a.finished),
    );
    const r = row.getBoundingClientRect(),
      f = $("feed").getBoundingClientRect();
    return Math.abs(r.y + r.height / 2 - f.y - f.height / 2);
  });
  assert(off < 2, "Unread jump is off by " + off);
  for (const cls of ["quiet", "focusGame"])
    assert.equal(
      await p.evaluate((cls) => {
        document.documentElement.classList.add(cls);
        select(channel === "general" ? "gaming" : "general");
        const n = $("posts").getAnimations().length;
        document.documentElement.classList.remove(cls);
        return n;
      }, cls),
      0,
    );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForFunction(() => calm());
  await p.evaluate(() => select(channel === "general" ? "gaming" : "general"));
  assert.equal(await moves(), 0);
  await p.emulateMedia({ reducedMotion: null });
  console.log("Channel transitions passed");

  // Voice, with a second person
  const invite = await p.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  const b = await open(2);
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  for (const page of [p, b]) {
    await page.waitForFunction(
      () => [...peers.values()][0]?.dc?.readyState === "open",
    );
    // RNNoise removes the fake microphone's beeps.
    await page.evaluate(() => (prefs.denoise = false));
    await page.click('[data-room="Lounge"]');
  }
  await p.waitForFunction(
    () => document.querySelectorAll("#people .speaking").length === 2,
  );
  await p.waitForFunction(
    () =>
      $("me").matches(".speaking") &&
      document.querySelectorAll("#members .speaking").length === 2,
  );
  const ring = (dir) =>
    p.waitForFunction(() => {
      const row = document.querySelector("#me.speaking");
      if (!row) return false;
      const c = getComputedStyle(row.querySelector(".avatar"), "::before");
      return (
        Number(c.opacity) > 0.9 &&
        row.style.getPropertyValue("--loud") > 0.2 &&
        c.borderColor
      );
    });
  assert.equal(await (await ring()).jsonValue(), "rgb(84, 232, 213)");
  await p.evaluate(() =>
    document.documentElement.style.setProperty("--accent", "#ff0000"),
  );
  assert.equal(await (await ring()).jsonValue(), "rgb(255, 0, 0)");
  await p.evaluate(() => applyLook(prefs));
  await shot("voice");
  await b.click("#mic");
  await p.waitForSelector("#people .roomMember.micOff");
  await b.waitForSelector("#me.micOff");
  assert.equal(await p.locator("#members .micOff").count(), 1);
  await p.waitForFunction(
    () => document.querySelectorAll("#people .speaking").length === 1,
  );
  await b.click("#deafen");
  await p.waitForSelector("#people .roomMember.deafOff[title=Deafened]");
  await shot("voice-deafened");
  await p.evaluate(() =>
    applyLook({ ...prefs, accent: "#ff4056", baseColor: "#120e13" }),
  );
  await still();
  await shot("voice-evil");
  await p.evaluate(() => applyLook(prefs));
  await b.click("#deafen");
  await b.click("#mic");
  await p.waitForFunction(() => !document.querySelector(".micOff, .deafOff"));
  // Rows rebuilt while someone talks keep their ring.
  assert(
    await p.evaluate(() => {
      talkingUntil.set(me, performance.now() + 500);
      roster();
      return !!document.querySelector("#people .speaking");
    }),
  );
  await p.evaluate(() => document.documentElement.classList.add("quiet"));
  await ring();
  assert.equal(
    await p.evaluate(
      () =>
        getComputedStyle(document.querySelector("#me .avatar"), "::before")
          .transform,
    ),
    "none",
  );
  await p.evaluate(() => document.documentElement.classList.remove("quiet"));
  await p.click("#navToggle");
  await settled();
  await shot("voice-collapsed");
  await p.click("#navToggle");
  await p.click("#voice");
  await p.waitForFunction(() => !document.querySelector(".speaking"));
  // Peers may send anything.
  await b.evaluate(() => {
    const peer = [...peers.values()][0];
    for (const muted of ["yes", 1, { a: 1 }, null])
      peer.control({ type: "voicestate", muted, deaf: "<b>" });
  });
  await still();
  assert.equal(await p.locator(".micOff, .deafOff").count(), 0);

  await p.click("#startParty");
  await p.fill("#partyTitle", "Friday raid");
  await p.click("#partyCreate");
  await p.waitForSelector("#partyView");
  await size(900, 625);
  await p.focus("#navGrip");
  await p.keyboard.press("ArrowRight");
  await settled();
  await fits();
  await controls("party, channels right");
  await shot("party-small");
  console.log("Speaking rings, muted marks and party passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

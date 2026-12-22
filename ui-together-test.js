// The theme, layout, pop-out and sound parts have to work with each other.
const { _electron } = require("playwright"),
  assert = require("node:assert");
(async () => {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid,
    ],
    timeout: 30000,
  });
  const errors = [];
  try {
    const p = await app.firstWindow();
    p.on("pageerror", (e) => (console.log(e.message), errors.push(e.message)));
    await p.waitForLoadState();
    await p.fill("#nickname", "Mira");
    await p.fill("#title", "Campfire");
    await p.fill("#port", "47935");
    await p.click("#start");
    await p.waitForSelector("#room");
    for (const text of ["Anyone up for a round tonight?", "I can be on at nine."]) {
      await p.fill("#message", text);
      await p.press("#message", "Enter");
    }
    await p.waitForFunction(() => posts.length === 2);

    // Settings holds every new part, and the reset button works from there.
    await p.click("#options");
    await p.getByText("Appearance", { exact: true }).click();
    assert(await p.isVisible("#resetLayout"));
    await p.locator("#lookWallpaper summary").click();
    await p.locator('.walls [data-wall="aurora"]').click();
    await p.click("#save");
    await p.waitForSelector("#modal", { state: "hidden" });

    // The chat window follows the look and the wallpaper.
    const opened = app.waitForEvent("window");
    await p.click("#popChat");
    const chat = await opened;
    chat.on("pageerror", (e) => errors.push(e.message));
    await chat.waitForSelector("#posts article");
    const wall = () =>
      chat.evaluate(
        () => document.querySelector("#wallpaper div").dataset.wall,
      );
    assert.equal(await wall(), "aurora");
    await p.waitForTimeout(400);
    await p.screenshot({ path: "together-main.png" });
    await chat.screenshot({ path: "together-chat.png" });
    await p.evaluate(() => {
      wallpaper.choose("dusk");
      wallpaper.commit();
      applyLook(prefs);
    });
    await chat.waitForFunction(
      () => document.querySelector("#wallpaper div").dataset.wall === "dusk",
    );
    await p.evaluate(() => applyLook({ ...prefs, oled: true }));
    await chat.waitForFunction(() =>
      document.documentElement.classList.contains("oled"),
    );
    assert.equal(
      await chat.evaluate(
        () =>
          getComputedStyle(document.querySelector("#room main"))
            .backgroundColor,
      ),
      "color(srgb 0 0 0)",
    );
    await chat.screenshot({ path: "together-oled.png" });

    // A message being read in the chat window makes no sound.
    await p.evaluate(() => {
      const page = window.open("", "sugar-chat");
      window.chatFocus = (v) => (page.document.hasFocus = () => v);
      document.hasFocus = () => false;
    });
    const reading = (focus) =>
      p.evaluate((v) => (chatFocus(v), isReading(channel)), focus);
    assert.equal(await reading(true), true);
    assert.equal(await reading(false), false);

    // Motion follows Sugar's own setting everywhere.
    await p.emulateMedia({ reducedMotion: "reduce" });
    const calmNow = (reduceMotion) =>
      p.evaluate((v) => (applyLook({ ...prefs, reduceMotion: v }), calm()), reduceMotion);
    assert.equal(await calmNow("system"), true);
    assert.equal(await calmNow("off"), false);
    assert.deepEqual(errors, []);
    console.log(
      "Theme, wallpaper, layout reset, chat window, reading state and motion setting work together",
    );
  } catch (e) {
    console.log(await app.windows()[0].evaluate(() => $("toast").textContent + $("start").textContent).catch(String));
    throw e;
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

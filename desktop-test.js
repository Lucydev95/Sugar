const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { once } = require("node:events");
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-desktop-"));
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + dir,
    ],
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => console.log(e.message));
    const visible = () =>
      app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].isVisible(),
      );
    async function waitVisibility(want) {
      for (let i = 0; i < 60; i++) {
        if ((await visible()) === want) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      throw Error("Expected window visibility " + want);
    }
    async function recover() {
      await waitVisibility(false);
      await app.evaluate(({ app }) => app.emit("second-instance", {}, []));
      await waitVisibility(true);
      await p.bringToFront();
    }
    async function control(id) {
      if (!process.env.SUGAR_TEST_X11) return p.click(id);
      await p.waitForTimeout(300);
      const rect = await p.locator(id).boundingBox();
      const bounds = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].getContentBounds(),
      );
      console.log("Native pointer", id, bounds.x + rect.x, bounds.y + rect.y);
      require("node:child_process").execFileSync("python3", [
        "native-click.py",
        String(Math.round(bounds.x + rect.x + rect.width / 2)),
        String(Math.round(bounds.y + rect.y + rect.height / 2)),
      ]);
    }
    await p.waitForSelector("#minWindow");
    await control("#maxWindow");
    await p.waitForSelector("#maxWindow.restoring");
    await control("#maxWindow");
    await p.waitForSelector("#maxWindow:not(.restoring)");
    await control("#minWindow");
    await recover();
    await p.fill("#nickname", "Mira");
    await p.fill("#title", "Test room");
    await p.fill("#port", "47889");
    await p.click("#start");
    await p.waitForSelector("#room");
    await p.fill("#message", "keep this draft");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    const id = await p.evaluate(() => me);
    for (const gaming of [false, true]) {
      await p.evaluate(
        (active) =>
          document.documentElement.classList.toggle("focusGame", active),
        gaming,
      );
      await control("#maxWindow");
      await p.waitForSelector("#maxWindow.restoring");
      await control("#maxWindow");
      await p.waitForSelector("#maxWindow:not(.restoring)");
      await control("#minWindow");
      await recover();
      if (gaming) {
        await control("#hideWindow");
        await recover();
      }
    }
    await p.evaluate(() =>
      document.documentElement.classList.remove("focusGame"),
    );
    await control("#hideWindow");
    await waitVisibility(false);
    if (process.env.TRAY_PROBE) {
      require("child_process").execFileSync(process.env.TRAY_PROBE, [], {
        stdio: "inherit",
      });
      await waitVisibility(true);
    } else await recover();
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].close();
    });
    await recover();
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].minimize();
    });
    await recover();
    assert.equal(await p.inputValue("#message"), "keep this draft");
    assert.equal(await p.evaluate(() => me), id);
    assert(await p.evaluate(() => Boolean(host)));
    await p.fill("#message", "hello again");
    await p.press("#message", "Enter");
    await p.waitForSelector("#posts article");
    console.log(
      "Maximize, restore, minimize, X, native close, relaunch and hosted chat continuity passed",
    );
    const closed = once(app, "close");
    // On a Mac the menu quits, which these key presses never reach.
    await (
      process.platform === "darwin"
        ? p.evaluate(() => api.windowAction("quit"))
        : p.keyboard.press("Control+q")
    ).catch(() => {});
    await Promise.race([
      closed,
      require("node:timers/promises")
        .setTimeout(10000, null, { ref: false })
        .then(() => {
          throw Error("Quit timed out");
        }),
    ]);
    console.log("Explicit quit passed");
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

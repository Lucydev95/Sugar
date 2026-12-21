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
    await p.waitForSelector("#minWindow");
    await p.click("#maxWindow");
    await p.waitForSelector("#maxWindow.restoring");
    await p.click("#maxWindow");
    await p.waitForSelector("#maxWindow:not(.restoring)");
    await p.click("#minWindow");
    await recover();
    await p.fill("#nickname", "Mira");
    await p.fill("#title", "Test room");
    await p.fill("#port", "47889");
    await p.click("#start");
    await p.waitForSelector("#room");
    await p.fill("#message", "keep this draft");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    const id = await p.evaluate(() => me);
    await p.click("#hideWindow");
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
    await p.keyboard.press("Control+q").catch(() => {});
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

// Clicks the window buttons with the real pointer. Playwright's own clicks skip
// the window's drag areas, so they cannot notice a header that takes the click.
// Needs an isolated X11 desktop with a window manager, see TESTS.md.
const { _electron } = require("playwright");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = ["minWindow", "maxWindow", "hideWindow"];
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-buttons-"));
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--ozone-platform=x11",
      "--user-data-dir=" + dir,
    ],
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      console.log(e.message);
      process.exitCode = 1;
    });
    await p.waitForSelector("#minWindow");
    // Count the clicks and leave the window where it is.
    await p.evaluate((ids) => {
      window.pressed = [];
      for (const id of ids) $(id).onclick = () => pressed.push(id);
    }, ids);
    async function check(name) {
      await wait(400);
      await p.evaluate(() => (pressed.length = 0));
      const at = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].getContentBounds(),
      );
      for (const id of ids) {
        const box = await p.locator("#" + id).boundingBox();
        execFileSync("python3", [
          "native-click.py",
          String(Math.round(at.x + box.x + box.width / 2)),
          String(Math.round(at.y + box.y + box.height / 2)),
        ]);
        await wait(150);
      }
      assert.deepEqual(await p.evaluate(() => pressed), ids, name);
    }
    const settings = async (button, name) => {
      const before = await p.locator("#windowControls").boundingBox();
      await p.click(button);
      await p.waitForSelector("#modal[open]");
      await check(name + " with a dialog open");
      assert.deepEqual(
        await p.locator("#windowControls").boundingBox(),
        before,
        name + ": the buttons moved",
      );
      await p.click("#close");
      await check(name + " after a dialog");
    };
    await check("start screen");
    await settings("#setupOptions", "start screen");
    await p.fill("#nickname", "Mira");
    await p.fill("#title", "Test room");
    await p.fill("#port", "47893");
    await p.click("#start");
    await p.waitForSelector("#room:not([hidden])");
    await check("room");
    await settings("#options", "room");
    // Even a header that reaches under the buttons must not take their clicks.
    // Without the member list, the chat's header is the one in that corner.
    await p.click("#asideToggle");
    await check("room without the member list");
    await p.addStyleTag({
      content:
        "#room main > header > .grow { position: fixed; inset: 0 0 auto; height: 68px; }",
    });
    await check("room with a header under the buttons");
    await settings("#options", "room with a header under the buttons");
    console.log("Window buttons passed");
  } finally {
    await app.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

"use strict";
// Run only in a disposable Windows VM with an isolated user profile.
const { _electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs");
const { spawn, execFileSync } = require("node:child_process");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  if (process.platform !== "win32" || process.env.SUGAR_TEST_REINSTALL !== "1")
    throw Error("Requires disposable Windows runner");
  const dir = path.join(process.env.LOCALAPPDATA, "Programs", "-Sugar-");
  const exe = path.join(dir, "-Sugar-.exe");
  const profile = fs.mkdtempSync(path.resolve("reinstall-profile-"));
  const args = ["--user-data-dir=" + profile];
  const open = (extra) =>
    _electron.launch({
      executablePath: exe,
      args: [...args, ...extra],
      timeout: 40000,
    });
  let sugar;
  try {
    sugar = await open([]);
    const old = await sugar.firstWindow();
    await old.fill("#nickname", "Nova");
    await old.fill("#title", "Existing room");
    await old.fill("#port", "47922");
    await old.click("#start");
    await old.waitForSelector("#room");
    await old.fill("#message", "saved chat");
    await old.press("#message", "Enter");
    await old.waitForSelector("#posts article");
    await sugar.close();
    sugar = null;
    await wait(1000);
    execFileSync(path.join(dir, "Uninstall.exe"), ["/S"], { timeout: 60000 });
    for (let i = 0; i < 100 && fs.existsSync(exe); i++) await wait(250);
    assert(!fs.existsSync(exe));
    await wait(1500);
    execFileSync(path.resolve("setup.exe"), ["/S"], { timeout: 90000 });
    fs.writeFileSync(path.join(profile, "rooms", "broken.json"), "{");
    sugar = await open([]);
    const page = await sugar.firstWindow();
    await page.waitForSelector("#setupOptions");
    assert.equal(await page.inputValue("#nickname"), "Nova");
    await page.getByText("Existing room", { exact: true }).click();
    await page.waitForSelector("#room");
    await page.getByText("saved chat", { exact: true }).waitFor();
    assert.equal(
      fs.readFileSync(path.join(profile, "rooms", "broken.json"), "utf8"),
      "{",
    );
    console.log(
      "Uninstall and reinstall preserved the existing room, chat and profile alongside unreadable metadata",
    );
    const state = () =>
      sugar.evaluate(({ BrowserWindow, screen }) => {
        const w = BrowserWindow.getAllWindows()[0];
        const b = w.getBounds(),
          d = screen.getPrimaryDisplay().workArea;
        return (
          w.isVisible() &&
          Math.abs(
            b.x - d.x - Math.max(0, Math.floor((d.width - b.width) / 2)),
          ) < 15
        );
      });
    await sugar.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      w.setPosition(-5000, -5000);
      w.hide();
    });
    assert(!(await state()));
    const child = spawn(exe, [...args, "--restore-window"], {
      stdio: "ignore",
    });
    for (let i = 0; i < 80 && !(await state()); i++) await wait(250);
    assert(await state());
    assert(await page.isVisible("#room"));
    console.log(
      "Recovery brought hidden window back to primary screen without a tray click",
    );
    await sugar.close();
    sugar = null;
    await wait(1000);
    sugar = await open(["--restore-window"]);
    await (await sugar.firstWindow()).waitForSelector("#setupOptions");
    assert(await state());
    console.log("Restore Sugar cold launch passed");
  } finally {
    if (sugar) await sugar.close().catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

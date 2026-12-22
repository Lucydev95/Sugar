"use strict";
// Counts the repeating work the page does when nobody needs it.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Runs before the page's own scripts.
function count() {
  const every = window.setInterval,
    clear = window.clearInterval,
    frame = window.requestAnimationFrame;
  window.repeating = new Map();
  window.frames = 0;
  window.setInterval = (fn, ms, ...rest) => {
    const id = every(fn, ms, ...rest);
    repeating.set(id, ms);
    return id;
  };
  window.clearInterval = (id) => {
    repeating.delete(id);
    clear(id);
  };
  window.requestAnimationFrame = (fn) => {
    window.frames++;
    return frame(fn);
  };
}
// Wake-ups per second from repeating timers.
const rate = (p) =>
  p.evaluate(() => [...repeating.values()].reduce((s, ms) => s + 1000 / ms, 0));
const fast = (p) =>
  p.evaluate(() => [...repeating.values()].filter((ms) => ms < 1000));
(async () => {
  const app = await _electron.launch({
    executablePath: process.env.EXE || path.resolve("linux/electron"),
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + path.resolve("tmp-idle" + process.pid),
    ],
    timeout: 40000,
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => {
      console.log(e.message);
      process.exitCode = 1;
    });
    await p.waitForFunction(() => document.readyState === "complete");
    await app.context().addInitScript(count);
    await p.reload();
    await p.waitForFunction(
      () => document.readyState === "complete" && window.repeating,
    );
    await p.waitForSelector("#start");
    await wait(1500);
    assert.deepEqual(await fast(p), [], "no fast timers on the home screen");
    assert.ok((await rate(p)) < 1, "home screen wakes less than once a second");
    const drawn = await p.evaluate(() => frames);
    await wait(1500);
    assert.equal(await p.evaluate(() => frames), drawn, "no frames requested");
    console.log("Quiet home screen passed");

    await p.fill("#nickname", "Mira");
    await p.fill("#port", "47971");
    await p.fill("#title", "Idle");
    await p.click("#start");
    await p.waitForSelector("#room");
    await wait(1500);
    assert.deepEqual(await fast(p), [], "no fast timers in a room");
    await p.evaluate(() => {
      const zone = meta.voice[0];
      $("zone").value = zone;
      return $("zone").onchange();
    });
    await p.waitForFunction(() => !!mic);
    await p.waitForFunction(() => calling);
    assert.ok((await fast(p)).length > 0, "speaking checks run in a call");
    await p.click("#voice");
    await p.waitForFunction(() => !mic && !calling);
    await wait(500);
    assert.deepEqual(await fast(p), [], "they stop after the call");
    console.log("Call timers start and stop passed");

    const tray = (name) =>
      app.evaluate(({ BrowserWindow }, name) => {
        const w = BrowserWindow.getAllWindows()[0];
        w[name]();
      }, name);
    await tray("hide");
    await p.waitForFunction(() => tucked);
    assert.equal(
      await p.evaluate(() => getComputedStyle($("room")).animationPlayState),
      "paused",
    );
    await tray("show");
    await p.waitForFunction(
      () =>
        !tucked && getComputedStyle($("room")).animationPlayState !== "paused",
    );
    console.log("Animations pause in the tray passed");
  } finally {
    await app.evaluate(({ app }) => app.quit()).catch(() => {});
    await app.close().catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});

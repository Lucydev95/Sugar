"use strict";
// The list of joined servers on the start screen and its green dots, with three
// servers and four desktop clients. SHOT=folder also saves pictures.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const root = path.join(process.cwd(), "tmp" + process.pid);
const names = ["Ann", "Ben", "Cas", "Dan"],
  titles = ["Night Shift", "Pizza Club", "The Hideout"];
const apps = [];
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE && !process.env.EXEAPP ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + root + i,
    ],
    timeout: 30000,
  });
  apps[i] = app;
  const p = await app.firstWindow();
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  await p.fill("#nickname", names[i]);
  return p;
}
// Titles in the list, with a * where the dot is on.
const list = (p) =>
  p.$$eval(".joinedServer button:first-child", (all) =>
    all.map((b) => b.textContent + (b.querySelector(".onlineDot") ? "*" : "")),
  );
// Asks at once instead of after a minute.
async function shows(p, wanted) {
  for (const end = Date.now() + 20000; ; ) {
    await p.evaluate(() => joinedServers.refresh());
    const now = await list(p);
    if (now.join() === wanted.join()) return;
    if (Date.now() > end) assert.deepEqual(now, wanted);
    await p.waitForTimeout(300);
  }
}
async function shot(p, name) {
  if (!process.env.SHOT) return;
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(process.env.SHOT, name + ".png") });
}
(async () => {
  const [a, b, c, d] = await Promise.all([0, 1, 2, 3].map(open));
  assert(await d.isHidden("#joined"));
  const hosts = [a, b, c];
  for (const [i, p] of hosts.entries()) {
    await p.fill("#title", titles[i]);
    await p.fill("#port", String(47960 + i));
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  for (const p of hosts) {
    await d.click("#join");
    await d.fill(
      "#url",
      await p.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1")),
    );
    await d.click("#start");
    await d.waitForSelector("#room");
    await d.click("#exit");
    await d.waitForSelector("#home");
  }
  // The last one used comes first
  await shows(d, ["The Hideout*", "Pizza Club*", "Night Shift*"]);

  // One host leaves, one turns invisible
  await b.click("#exit");
  await b.getByText("Stop server", { exact: true }).click();
  await b.waitForSelector("#home");
  await shows(d, ["The Hideout*", "Pizza Club", "Night Shift*"]);
  await shot(d, "start-screen");
  await c.evaluate(() => api.send({ type: "presence", state: "invisible" }));
  await shows(d, ["The Hideout", "Pizza Club", "Night Shift*"]);
  // Own servers are not in the list, and nobody is on them while they are closed
  assert(await b.isHidden("#joined"));
  assert.equal(await b.locator("#saved .onlineDot").count(), 0);

  // The dots come by themselves when the window is opened again
  await b.click("#saved button");
  await b.waitForSelector("#room");
  await d.evaluate(() => api.windowAction("hide"));
  await d.waitForFunction(() => tucked);
  assert.equal((await list(d))[1], "Pizza Club");
  await apps[3].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].show(),
  );
  await d.waitForFunction(
    () => document.querySelectorAll(".onlineDot").length === 2,
  );

  // The setting
  const setting = async (on) => {
    await d.click("#setupOptions");
    await d.click('#modal button:text-is("Network & updates")');
    await d.setChecked("#serverDots", on);
    await shot(d, "setting");
    await d.click('#modal button:text-is("Save settings")');
    await d.waitForFunction(() => !$("modal").open);
  };
  await setting(false);
  await d.waitForFunction(() => !document.querySelector(".onlineDot"));
  await setting(true);
  await shows(d, ["The Hideout", "Pizza Club*", "Night Shift*"]);

  // One click joins again, without the invite
  await d.click('.joinedServer button:has-text("Night Shift")');
  await d.waitForSelector("#room");
  assert.equal(await d.textContent("#server"), "Night Shift");
  assert.equal(await d.textContent("#status"), "●  Connected");
  await d.click("#exit");
  await d.waitForSelector("#home");
  await shows(d, ["Night Shift*", "The Hideout", "Pizza Club*"]);

  // Removing one
  await d.click(".joinedServer:nth-of-type(2) [title='Remove from the list']");
  await d.click("#content .danger");
  await shows(d, ["Night Shift*", "Pizza Club*"]);

  // A closed server says so, and the list survives a restart
  await a.click("#exit");
  await a.getByText("Stop server", { exact: true }).click();
  await a.waitForSelector("#home");
  await d.click('.joinedServer button:has-text("Night Shift")');
  await d.waitForFunction(() => !$("start").disabled && $("url").value);
  assert(await d.isVisible("#home"));
  await apps[3].close();
  const e = await open(3);
  await shows(e, ["Night Shift", "Pizza Club*"]);
  // Room for a small window
  assert(
    await e.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log("Joined servers and their green dots passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps) await app?.close().catch(() => {});
    process.exit();
  });

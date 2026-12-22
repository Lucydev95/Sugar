const { _electron } = require("playwright"),
  assert = require("node:assert");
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
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => console.log(i, e.message));
  p.on("console", (m) => {
    if (m.type() !== "log") console.log(i, m.text().slice(0, 160));
  });
  await p.fill("#nickname", "" + ["", "Mira", "Nova"][i]);
  return p;
}
(async () => {
  const p = await open(1);
  await apps[0].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setContentSize(900, 625),
  );
  const look = async () => {
    await p.click("#setupOptions");
    await p.getByText("Appearance", { exact: true }).click();
  };
  await look();
  await p.waitForTimeout(300);
  await p.screenshot({ path: "Appearance.png" });
  for (const name of ["Reef", "Ember", "Lagoon", "Glacier"])
    await p.getByText(name, { exact: true }).click();
  await p.fill("#accent", "#66eeaa");
  await p.fill("#baseColor", "#002233");
  await p.fill("#glass", "43");
  await p.selectOption("#density", "compact");
  await p.click("#lookAccess summary");
  await p.selectOption("#reduceMotion", "on");
  await p.click("#save");
  await p.waitForSelector("#modal", { state: "hidden" });
  await p.reload();
  await p.waitForSelector("#setupOptions");
  assert(
    await p.evaluate(
      () =>
        prefs.accent === "#66eeaa" &&
        prefs.baseColor === "#002233" &&
        prefs.glass === 43 &&
        document.documentElement.matches(".compact.quiet"),
    ),
  );
  await look();
  await p.getByText("Lagoon", { exact: true }).click();
  await p.click("#close");
  // The dialog close event runs asynchronously, especially on busy builders.
  await p.waitForFunction(
    () => !$("modal").open && !$("modal").classList.contains("wide"),
  );
  assert.equal(
    await p.evaluate(() =>
      document.documentElement.style.getPropertyValue("--accent"),
    ),
    "#66eeaa",
  );
  await look();
  await p.click("#reset");
  await p.click("#save");
  await p.waitForSelector("#modal", { state: "hidden" });
  assert(await p.evaluate(() => prefs.reduceMotion === "system" && prefs.density === "spacious"));
  await p.fill("#nickname", "Mira");
  await p.fill("#title", "After Hours");
  await p.fill("#port", "47884");
  await p.click("#start");
  await p.waitForSelector("#room");
  assert(
    await p.evaluate(() => {
      const h = document.querySelector("main header");
      return h.scrollWidth <= h.clientWidth + 1;
    }),
  );
  await p.click("#gaming");
  await p.click("#focusMode");
  assert(await p.isHidden("aside"));
  await p.click("#gaming");
  await p.click("#focusMode");
  assert(await p.isVisible("aside"));
  await p.click("#invite");
  await p.fill("#content [list=addresses]", "127.0.0.1");
  await p.getByText("Copy private invite").click();
  await p.waitForSelector("#modal", { state: "hidden" });
  const invite = await apps[0].evaluate(({ clipboard }) =>
    clipboard.readText(),
  );
  assert(invite.startsWith("sugar://127.0.0.1:47884/"));
  const b = await open(2);
  await b.click("#join");
  await b.fill("#url", invite);
  await b.click("#start");
  await b.waitForSelector("#room");
  // RNNoise removes the fake microphone's beeps.
  for (const page of [p, b])
    await page.evaluate(() => (prefs.denoise = false));
  await p.click('[data-room="Lounge"]');
  await b.click('[data-room="Lounge"]');
  await p.waitForFunction(
    () => document.querySelectorAll("#people .speaking").length === 2,
  );
  await b.click("#mic");
  await p.waitForFunction(
    () => document.querySelectorAll("#people .speaking").length === 1,
  );
  console.log(
    "Appearance, reset, persistence, cancel, gaming mode, minimum width, private invite and live two-peer voice indicators passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const a of apps) await a.close();
  });

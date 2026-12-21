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
const fs = require("node:fs"),
  path = require("node:path");
(async () => {
  const a = await open(1),
    b = await open(2);
  const close = (p) => p.click("#close");
  const click = (p, t) => p.getByText(t, { exact: true }).first().click();
  await a.fill("#port", "47889");
  await a.fill("#title", "Night Shift");
  await a.click("#start");
  await a.waitForSelector("#room");
  const invite = process.env.INTERNET
    ? await a.evaluate(() => api.internetInvite())
    : await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"));
  async function join() {
    await b.click("#join");
    await b.fill("#url", invite);
    await b.click("#start");
    await b.waitForSelector("#room");
    for (const p of [a, b])
      await p.waitForFunction(
        () => [...peers.values()][0]?.dc?.readyState === "open",
      );
  }
  await join();
  assert(await a.evaluate(() => prefs.gate === 20));
  await a.click("#options");
  assert(
    !(await a.locator("summary").filter({ hasText: "Member volume" }).count()),
  );
  await click(a, "Appearance");
  await click(a, "Evil");
  await a.click("#save");
  await a.waitForSelector("#modal", { state: "hidden" });
  assert(
    await a.evaluate(() => document.documentElement.classList.contains("evil")),
  );
  assert(!(await b.isVisible("#addVoice")));
  for (const [kind, label] of [
    ["Text", "news"],
    ["Voice", "Raid"],
  ]) {
    await a.click("#add" + kind);
    await a.fill("#newChannel", label);
    await a
      .getByRole("button", {
        name: "Create " + kind.toLowerCase() + " channel",
        exact: true,
      })
      .filter({ visible: true })
      .last()
      .click();
  }
  await b.waitForFunction(
    () => meta.voice.includes("Raid") && meta.text.includes("news"),
  );
  await a.evaluate(() => {
    window.notes = [];
    const old = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const o = old.call(this);
      notes.push(o);
      return o;
    };
  });
  for (const p of [a, b]) await p.click('[data-room="Raid"]');
  await a.waitForFunction(
    () => document.querySelectorAll(".roomMember").length === 2,
  );
  await a.click("#mic");
  assert(await a.isVisible("#mic.muted"));
  await a.click("#deafen");
  assert.deepEqual(
    await a.evaluate(() => notes.map((o) => o.frequency.value)),
    [392, 587, 784, 622, 415, 440, 220],
  );
  await a.click("#deafen");
  await b.fill("#message", "Please remove");
  await b.press("#message", "Enter");
  await a.waitForSelector("article");
  assert(!(await b.locator('[aria-label="Delete message"]').count()));
  await a.locator('[aria-label="Delete message"]').click();
  await a.locator("#content .danger").click();
  for (const p of [a, b]) await p.waitForFunction(() => !posts.length);
  await a
    .locator(".roomMember")
    .filter({ hasText: "Nova" })
    .click({ button: "right" });
  for (const id of ["level", "streamLevel"])
    await a.evaluate((id) => {
      $(id).value = 50;
      $(id).oninput();
    }, id);
  await a.check("#localMute");
  assert(
    await a.evaluate(() => {
      const p = [...peers.values()][0];
      return (
        p.audio.volume === 0.45 &&
        p.game.volume === 0.4 &&
        p.audio.muted &&
        p.localMute
      );
    }),
  );
  await close(a);
  await a
    .locator("#members .person")
    .filter({ hasText: "Nova" })
    .click({ button: "right" });
  assert(await a.isChecked("#localMute"));
  await a.uncheck("#localMute");
  await close(a);
  await a.waitForTimeout(500);
  if (process.env.SHOT) await a.screenshot({ path: process.env.SHOT });
  console.log(
    "Evil, gate, context menus, room creation, cues, local mix and owner deletion passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

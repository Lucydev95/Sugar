// The right-click menu of text channels and voice rooms, as owner, moderator and
// member. SHOT=folder also saves pictures.
const { _electron } = require("playwright"),
  assert = require("node:assert"),
  path = require("node:path");
const apps = [],
  names = ["", "Mira", "Nova", "Koa"];
const root = path.join(process.cwd(), "tmp" + process.pid);
async function open(i) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--use-fake-device-for-media-stream=fps=60",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + root + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  await p.fill("#nickname", names[i]);
  return p;
}
(async () => {
  const [a, b, c] = await Promise.all([open(1), open(2), open(3)]);
  const row = (p, name) => p.locator(`[data-menu="${name}"]`);
  const item = (p, title) =>
    p.locator("#channelMenu").getByText(title, { exact: true });
  async function menu(p, name) {
    // An open menu can cover the next row.
    if (await p.isVisible("#channelMenu")) await p.keyboard.press("Escape");
    await row(p, name).click({ button: "right" });
    return p.locator("#channelMenu button").allInnerTexts();
  }
  const closed = (p) => p.waitForSelector("#channelMenu", { state: "hidden" });
  const toast = (p, text) =>
    p.waitForFunction((t) => $("toast").textContent.includes(t), text);
  async function shot(p, name) {
    if (!process.env.SHOT) return;
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(process.env.SHOT, name + ".png") });
  }

  await a.fill("#port", "47961");
  await a.fill("#title", "Menu test");
  await a.click("#start");
  await a.waitForSelector("#room");
  await a.click("#invite");
  await a.selectOption("#maxUses", "0");
  await a.fill("[list=addresses]", "127.0.0.1");
  await a.getByText("Copy private invite").click();
  await a.waitForSelector("#modal", { state: "hidden" });
  const url = await apps[0].evaluate(({ clipboard }) => clipboard.readText());
  for (const p of [b, c]) {
    await p.click("#join");
    await p.fill("#url", url);
    await p.click("#start");
    await p.waitForSelector("#room");
  }
  const nova = await b.evaluate(() => me);
  await a.evaluate(
    (key) => api.send({ type: "role", key, value: "Moderator" }),
    nova,
  );
  await b.waitForFunction(() => manager());

  // Everyone gets the basics, and managers also rename and delete.
  const basics = ["Mute", "Notification settings"];
  assert.deepEqual(await menu(c, "gaming"), basics);
  assert.deepEqual(await menu(c, "Lounge"), ["Join"]);
  await c.keyboard.press("Escape");
  await closed(c);
  for (const p of [a, b])
    assert.deepEqual(await menu(p, "gaming"), [...basics, "Rename", "Delete"]);
  await shot(b, "text-menu");
  assert.deepEqual(await menu(b, "Lounge"), ["Join", "Rename", "Delete"]);
  await shot(b, "voice-menu");
  await b.click("#feed");
  await closed(b);

  // Keyboard: open, move, wrap around and leave
  await row(b, "gaming").focus();
  await b.keyboard.press("Shift+F10");
  await b.waitForSelector("#channelMenu:not([hidden])");
  const focused = () => b.evaluate(() => document.activeElement.textContent);
  assert.equal(await focused(), "Mute");
  await b.keyboard.press("ArrowUp");
  assert.equal(await focused(), "Delete");
  await b.keyboard.press("ArrowDown");
  assert.equal(await focused(), "Mute");
  await b.keyboard.press("Escape");
  await closed(b);
  assert.equal(
    await b.evaluate(() => document.activeElement.dataset.menu),
    "gaming",
  );
  // Inside the window, also when opened in its corner
  await b.evaluate(() =>
    document.querySelector('[data-menu="gaming"]').dispatchEvent(
      new MouseEvent("contextmenu", {
        clientX: innerWidth - 2,
        clientY: innerHeight - 2,
        cancelable: true,
      }),
    ),
  );
  assert(
    await b.evaluate(() => {
      const r = $("channelMenu").getBoundingClientRect();
      return r.right <= innerWidth && r.bottom <= innerHeight;
    }),
  );
  await b.keyboard.press("Escape");
  console.log("Entries per role, keyboard and position passed");

  // Mute, read and settings
  await menu(c, "gaming");
  await item(c, "Mute").click();
  assert(await c.evaluate(() => channelMuted("gaming")));
  await c.waitForSelector('[data-menu="gaming"].silenced');
  await menu(c, "gaming");
  await item(c, "Unmute").click();
  assert(!(await c.evaluate(() => channelMuted("gaming"))));
  await row(a, "gaming").click();
  await a.fill("#message", "new here");
  await a.press("#message", "Enter");
  await c.waitForSelector('[data-menu="gaming"].unread');
  assert.equal((await menu(c, "gaming"))[0], "Mark as read");
  await item(c, "Mark as read").click();
  assert.equal(await c.locator(".unread").count(), 0);
  await menu(c, "gaming");
  await item(c, "Notification settings").click();
  await c.waitForSelector("#channelLevel");
  await c.click("#close");
  console.log("Mute, mark as read and notification settings passed");

  // A moderator renames, and deletes only after confirming.
  await menu(b, "gaming");
  await item(b, "Rename").click();
  await shot(b, "rename");
  assert((await b.locator("#renameChannel").boundingBox()).width > 200);
  await b.fill("#renameChannel", "general");
  await b.getByText("Save name").click();
  assert(await b.isVisible("#modal"));
  await b.fill("#renameChannel", "games");
  await b.getByText("Save name").click();
  await b.waitForSelector("#modal", { state: "hidden" });
  await toast(b, "You renamed #gaming to #games.");
  await c.waitForFunction(() => channels.includes("games"));
  await row(c, "games").click();
  // Someone else's open menu goes away with the channel.
  await menu(a, "games");
  await menu(b, "games");
  await item(b, "Delete").click();
  await shot(b, "delete");
  await b.getByText("Cancel", { exact: true }).click();
  assert(await b.evaluate(() => channels.includes("games")));
  await menu(b, "games");
  await item(b, "Delete").click();
  await b.getByText("Delete #games", { exact: true }).click();
  await c.waitForFunction(
    () => channel === "general" && !channels.includes("games"),
  );
  await closed(a);
  await toast(b, "deleted #games");
  console.log("Moderator rename and delete passed");

  // Voice rooms: join, delete under a caller, leave
  await a.evaluate(() =>
    api.send({ type: "channel", key: "voice", value: "Den" }),
  );
  await row(c, "Den").waitFor();
  await menu(c, "Den");
  await item(c, "Join").click();
  await c.waitForFunction(() => !!mic && member(me).zone === "Den");
  assert.deepEqual(await menu(c, "Den"), ["Leave"]);
  await c.keyboard.press("Escape");
  await row(b, "Den").waitFor();
  await menu(b, "Den");
  await item(b, "Delete").click();
  await b.getByText("Delete Den", { exact: true }).click();
  await c.waitForFunction(
    () => !!mic && member(me).zone !== "Den" && !meta.voice.includes("Den"),
  );
  await menu(c, await c.inputValue("#zone"));
  await item(c, "Leave").click();
  await c.waitForFunction(() => !mic);

  // The last room stays, and an older host lets only the owner delete.
  while ((await a.evaluate(() => meta.voice.length)) > 1) {
    const [last, count] = await a.evaluate(() => [
      meta.voice.at(-1),
      meta.voice.length,
    ]);
    await menu(a, last);
    await item(a, "Delete").click();
    await a.getByText("Delete " + last, { exact: true }).click();
    await a.waitForFunction((n) => meta.voice.length < n, count);
  }
  await menu(a, await a.evaluate(() => meta.voice[0]));
  assert(await item(a, "Delete").isDisabled());
  await a.keyboard.press("Escape");
  await b.evaluate(() => (features = []));
  assert.deepEqual(await menu(b, "general"), [...basics, "Rename"]);
  await b.keyboard.press("Escape");
  await b.click("#manage");
  await b.click("#adminTab-channels");
  assert.equal(await b.locator('[aria-label="Delete general"]').count(), 0);
  await b.click("#close");
  await b.evaluate(() => (features = ["moderator-delete"]));
  await b.click("#manage");
  await b.click("#adminTab-channels");
  assert.equal(await b.locator('[aria-label="Delete general"]').count(), 1);
  assert.equal(await b.locator("#admin-channels .adminPerms").count(), 0);
  await shot(b, "moderator-settings");
  // A menu that is open when the role goes away closes.
  await b.click("#close");
  await menu(b, "general");
  await a.evaluate(
    (key) => api.send({ type: "role", key, value: "Member" }),
    nova,
  );
  await closed(b);
  assert.deepEqual(await menu(b, "general"), basics);
  console.log(
    "Voice rooms, the last room, older hosts and role changes passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

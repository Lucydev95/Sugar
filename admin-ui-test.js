// Server settings, moderation, permissions, invites, templates, AFK and backups
// with three real clients. SHOT=folder also saves pictures of every screen.
const { _electron } = require("playwright"),
  assert = require("node:assert"),
  fs = require("node:fs"),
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
  p.setDefaultTimeout(32000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  await p.fill("#nickname", names[i]);
  return p;
}
(async () => {
  const a = await open(1),
    b = await open(2),
    c = await open(3);
  const close = (p) => p.click("#close");
  const text = (p, s) => p.innerText(s);
  const tab = async (p, id) => {
    if (!(await p.isVisible(".serverSettings"))) await p.click("#manage");
    await p.click("#adminTab-" + id);
  };
  const says = (p, s) =>
    p.waitForFunction(
      (s) =>
        document.querySelector("#content > .info")?.textContent.includes(s),
      s,
    );
  const row = (p, name) => p.locator(`[data-channel="${name}"]`);
  const says2 = (p, s) =>
    p.waitForFunction((s) => $("content").textContent.includes(s), s);
  async function shot(p, name) {
    if (!process.env.SHOT) return;
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(process.env.SHOT, name + ".png") });
  }
  async function join(p, url) {
    if (await p.isVisible("#modal")) await close(p);
    await p.click("#join");
    await p.fill("#url", url);
    await p.click("#start");
  }
  const joined = (p) => p.waitForSelector("#room");
  const linked = (n, ...pages) =>
    Promise.all(
      pages.map((p) =>
        p.waitForFunction(
          (n) =>
            peers.size === n &&
            [...peers.values()].every((x) => x.dc?.readyState === "open"),
          n,
        ),
      ),
    );
  async function say(p, message) {
    await p.fill("#message", message);
    await p.press("#message", "Enter");
  }
  const pick = (p, name) =>
    p.locator("#channels button").filter({ hasText: name }).click();
  const invite = async (uses, label = "") => {
    await a.click("#invite");
    await a.selectOption("#maxUses", String(uses));
    await a.fill("#inviteName", label);
    await a.fill("[list=addresses]", "127.0.0.1");
    await a.evaluate(() => ($("lifetime").value = "3600"));
    await shot(a, "invite");
    await a.getByText("Copy private invite").click();
    await a.waitForSelector("#modal", { state: "hidden" });
    return apps[0].evaluate(({ clipboard }) => clipboard.readText());
  };

  // Templates
  await a.fill("#port", "47960");
  await a.fill("#title", "Night Shift");
  await a.selectOption("#template", "builtin/Community");
  await shot(a, "create");
  await a.click("#start");
  await joined(a);
  assert.deepEqual(await a.evaluate(() => meta.afk), {
    zone: "AFK",
    minutes: 30,
  });
  assert(await a.evaluate(() => channels.includes("moderators")));
  assert.equal(await a.inputValue("#template"), "");
  await a.waitForFunction(() => !$("message").disabled);

  // A single-use invite admits one person
  const single = await invite(1, "Raid night");
  await join(b, single);
  await joined(b);
  await linked(1, a, b);
  await join(c, single);
  await c.waitForFunction(() =>
    $("toast").textContent.startsWith("Disconnected"),
  );
  assert(await c.isHidden("#room"));
  await join(c, await invite(0, "Friends"));
  await joined(c);
  await linked(2, a, b, c);
  await tab(a, "invites");
  await says2(a, "Raid night");
  await says2(a, "Used 1 of 1");
  await says2(a, "Friends");
  await shot(a, "settings-invites");
  await close(a);
  console.log("Template creation and limited, named invites passed");

  // Restricted channels
  assert(!(await b.evaluate(() => channels.includes("moderators"))));
  assert(
    await a
      .locator("#channels button")
      .filter({ hasText: "rules" })
      .locator(".lockMark")
      .count(),
  );
  await a.evaluate(() => {
    window.direct = [];
    const old = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (m) {
      direct.push(String(m));
      return old.call(this, m);
    };
  });
  await pick(a, "moderators");
  await say(a, "staff secret");
  await a.waitForFunction(() => posts.some((p) => p.text === "staff secret"));
  await pick(a, "general");
  await say(a, "hello all");
  for (const p of [b, c])
    await p.waitForFunction(() => posts.some((p) => p.text === "hello all"));
  assert(
    !(await b.evaluate(() => JSON.stringify([posts, meta]).includes("secret"))),
  );
  assert(
    await a.evaluate(
      () => direct.filter((m) => m.includes("hello all")).length === 2,
    ),
  );
  assert(
    !(await a.evaluate(() => direct.some((m) => m.includes("staff secret")))),
  );
  await b.fill("#message", "kept draft");
  await pick(b, "rules");
  assert(await b.isDisabled("#message"));
  assert.match(
    await b.getAttribute("#message", "placeholder"),
    /Moderators and up/,
  );
  await b.click('[data-room="Staff"]', { force: true });
  await b.waitForFunction(() => $("toast").textContent.includes("Staff"));
  assert(await b.evaluate(() => !mic));
  assert.equal(await b.locator('[data-room="Staff"].locked').count(), 1);
  // Even a modified client cannot show its text to others directly
  await b.evaluate(() => {
    for (const p of peers.values())
      p.dc.send(
        JSON.stringify({
          type: "chat",
          channel: "rules",
          id: crypto.randomUUID(),
          text: "forged",
        }),
      );
  });
  await pick(b, "general");
  assert.equal(await b.inputValue("#message"), "kept draft");
  await b.fill("#message", "");
  await say(b, "after");
  await a.waitForFunction(() => posts.some((p) => p.text === "after"));
  assert(!(await a.evaluate(() => posts.some((p) => p.text === "forged"))));
  await shot(b, "member-view");

  // Opening a channel brings its history without marking it unread
  await tab(a, "channels");
  await row(a, "text/moderators")
    .locator('[name="view"]')
    .selectOption("Reader");
  await says(a, "changed who can use #moderators");
  await b.waitForFunction(
    () =>
      channels.includes("moderators") &&
      posts.some((p) => p.text === "staff secret") &&
      !pendingPosts.size,
  );
  await row(a, "text/moderators")
    .locator('[name="view"]')
    .selectOption("Owner");
  assert.equal(
    await row(a, "text/moderators").locator('[name="send"]').inputValue(),
    "Owner",
  );
  await b.waitForFunction(
    () =>
      !channels.includes("moderators") &&
      !posts.some((p) => p.text === "staff secret"),
  );
  console.log("Restricted channels, direct copies, locks and history passed");

  // Rename and delete, with typing kept across refreshes
  await pick(b, "introductions");
  await say(b, "I am Nova");
  await b.fill("#message", "half written");
  await a.waitForFunction(() => posts.some((p) => p.text === "I am Nova"));
  await row(a, "text/introductions").getByText("Rename").click();
  await a.fill("#renameChannel", "hel");
  await a.waitForTimeout(3600);
  assert.equal(
    await a.evaluate(() => document.activeElement.id),
    "renameChannel",
  );
  await a.keyboard.type("lo");
  await shot(a, "settings-channels");
  await a.keyboard.press("Enter");
  await b.waitForFunction(() => channel === "hello");
  assert.equal(await text(b, "#channel"), "hello");
  assert.equal(await b.inputValue("#message"), "half written");
  assert(
    await b.evaluate(
      () => posts.find((p) => p.text === "I am Nova").channel === "hello",
    ),
  );
  assert(await b.isVisible("article"));
  await says(a, "You renamed #introductions to #hello.");
  await row(a, "text/hello").getByText("Delete").click();
  assert(await a.evaluate(() => channels.includes("hello")));
  await a.getByText("Delete channel", { exact: true }).click();
  await b.waitForFunction(
    () => channel === "general" && !posts.some((p) => p.channel === "hello"),
  );
  await a.fill("#newChannel", "Plans 1");
  await a.click("#createChannel");
  await c.waitForFunction(() => channels.includes("Plans-1"));
  await close(a);

  // Voice rename keeps callers connected. Deletion moves them.
  await b.click('[data-room="Events"]');
  await b.waitForFunction(() => !!mic);
  await tab(a, "channels");
  await row(a, "voice/Events").getByText("Rename").click();
  await a.fill("#renameChannel", "Party");
  await a.keyboard.press("Enter");
  await b.waitForFunction(
    () => $("zone").value === "Party" && member(me).zone === "Party" && !!mic,
  );
  await row(a, "voice/Party").getByText("Delete").click();
  await a.getByText("Delete channel", { exact: true }).click();
  await b.waitForFunction(
    () => $("zone").value === "Lounge" && member(me).zone === "Lounge" && !!mic,
  );
  console.log("Channel rename, deletion and voice moves passed");

  // AFK
  await a.fill("#afkMinutes", "5");
  await a.click("#saveAfk");
  await says(a, "AFK room after 5 min");
  await b.waitForFunction(() => meta.afk.minutes === 5);
  await b.evaluate(() => {
    const now = performance.now.bind(performance);
    window.skip = 0;
    performance.now = () => now() + skip;
    $("mic").click();
  });
  await b.waitForTimeout(700);
  await b.evaluate(() => (skip = 4 * 60000));
  await b.waitForTimeout(700);
  assert.equal(await b.evaluate(() => $("zone").value), "Lounge");
  // Never while sharing a screen
  await b.evaluate(() => {
    display = new MediaStream();
    skip = 20 * 60000;
  });
  await b.waitForTimeout(700);
  assert.equal(await b.evaluate(() => $("zone").value), "Lounge");
  await b.evaluate(() => (display = null));
  await b.waitForTimeout(700);
  await b.evaluate(() => (skip = 25 * 60000 + 1000));
  await b.waitForFunction(
    () =>
      member(me).zone === "AFK" && $("toast").textContent.includes("inactive"),
  );
  assert.equal(await b.getAttribute("#mic", "aria-pressed"), "true");
  await b.click("#voice");
  console.log("AFK move and mute passed");

  // Template saving, dashboard and the other tabs
  await a.fill("#templateName", "My crew");
  await a.click("#saveTemplate");
  await a.waitForSelector('[data-template="My crew"]');
  await shot(a, "settings-channels-end");
  await tab(a, "overview");
  await a.waitForFunction(() => {
    const v = (k) => document.querySelector(`[data-stat="${k}"]`).textContent;
    return (
      v("connected").startsWith("3") &&
      /total/.test(v("in")) &&
      document.querySelectorAll(".adminTable tbody tr").length === 3
    );
  });
  await shot(a, "settings-overview");
  await tab(a, "members");
  await says2(a, "Koa");
  await shot(a, "settings-members");
  const koa = await c.evaluate(() => me);
  await a.locator(`[data-member="${koa}"] select`).selectOption("Moderator");
  await c.waitForFunction(() => roleOf(me) === "Moderator");
  await c.click("#manage");
  assert.equal(await c.locator("#adminTab-look, #adminTab-backups").count(), 0);
  await c.click("#adminTab-channels");
  assert.equal(
    await c
      .locator("#admin-channels button")
      .filter({ hasText: "Delete" })
      .count(),
    await c.evaluate(() => channels.length + meta.voice.length),
  );
  assert.equal(await c.locator(".adminPerms").count(), 0);
  await c.click("#adminTab-members");
  await c.waitForSelector(
    `[data-member="${await b.evaluate(() => me)}"] button`,
  );
  assert(
    await c
      .locator(`[data-member="${await a.evaluate(() => me)}"] button`)
      .first()
      .isHidden(),
  );
  await close(c);
  await b.click("#manage");
  assert.equal(await b.locator("[role=tab]").count(), 0);
  await close(b);
  await tab(a, "look");
  await shot(a, "settings-look");
  await a.setInputFiles("#server-icon", "app/sugar.png");
  await b.waitForFunction(() => !!meta.icon);
  console.log("Dashboard, roles, templates and per-role settings passed");

  // Kick
  const nova = await b.evaluate(() => me);
  await a.click("#adminTab-members");
  await a.locator(`[data-member="${nova}"]`).getByText("Kick").click();
  await a.fill("#removeReason", "Take a break");
  await a.click("#confirmRemoval");
  await b.waitForFunction(
    () => $("heading").textContent === "You were removed",
  );
  assert.match(await text(b, "#content"), /Night Shift[^]*Take a break/);
  await b.waitForTimeout(2500);
  assert(await b.isVisible("#home"));
  assert.equal(await text(b, "#heading"), "You were removed");
  await says(a, "You kicked Nova. Reason: Take a break");
  await close(a);
  await join(b, single);
  await b.waitForFunction(() =>
    $("toast").textContent.startsWith("Disconnected"),
  );
  await join(
    b,
    await a.evaluate(() => host.invite.replace(/\/\/[^:]+/, "//127.0.0.1")),
  );
  await joined(b);

  // Ban, refusal and unban
  await a.locator("#members .person").filter({ hasText: "Nova" }).click();
  await a.click("#ban");
  await a.selectOption("#banTime", "604800");
  await a.fill("#removeReason", "<b>Spam</b>");
  await a.check("#banReset");
  await shot(a, "ban");
  const main = await a.evaluate(() => host.invite);
  await a.click("#confirmRemoval");
  await b.waitForFunction(() => $("heading").textContent === "You are banned");
  assert.match(await text(b, "#content"), /<b>Spam<\/b>[^]*The ban ends/);
  await shot(b, "banned");
  await a.waitForFunction((old) => host.invite !== old, main);
  const next = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await join(b, next);
  await b.waitForFunction(() =>
    $("content").textContent.includes("because you are banned"),
  );
  assert.match(await text(b, "#content"), /Spam/);
  await tab(a, "bans");
  await says2(a, "Reason: <b>Spam</b>");
  await shot(a, "settings-bans");
  await a.locator("[data-ban] button").click();
  await says(a, "You unbanned Nova.");
  await join(b, next);
  await joined(b);
  console.log("Kick, ban with link reset, refusal message and unban passed");

  // Resetting and revoking links
  await a.click("#adminTab-invites");
  await says2(a, "No active invite links.");
  await a.click("#resetLinks");
  await shot(a, "settings-reset");
  await a.getByText("Reset all links", { exact: true }).click();
  await a.waitForFunction((old) => !host.invite.endsWith(old.slice(-64)), next);
  await close(a);
  await invite(5, "Late");
  await tab(a, "invites");
  await a.locator("[data-invite] button").click();
  await a.waitForSelector("[data-invite]", { state: "detached" });
  await tab(a, "activity");
  for (const s of [
    "You kicked Nova. Reason: Take a break",
    "You banned Nova for 7 days. Reason: <b>Spam</b>",
    "You reset all invite links.",
    "Koa joined the server.",
    "You made Koa a moderator.",
    "You deleted #hello.",
    "You revoked the invite link “Late”.",
  ])
    await says2(a, s);
  await shot(a, "settings-activity");
  console.log("Link reset, revocation and activity log passed");

  // Backups
  const dir = root + "backups";
  fs.mkdirSync(dir);
  await apps[0].evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, dir);
  await tab(a, "backups");
  await a.click("#saveBackup");
  await says(a, "Choose a backup folder first");
  await a.getByText("Choose folder").click();
  await a.waitForFunction((d) => $("backupDir").textContent === d, dir);
  await a.fill("#backupHours", "12");
  await a.check("#backupEnabled");
  await a.fill("#backupPass", "short");
  await a.click("#saveBackup");
  await says(a, "at least 10 characters");
  await a.fill("#backupPass", "a long enough password");
  await a.click("#saveBackup");
  await says(a, "Backup settings saved.");
  assert.equal(await a.inputValue("#backupPass"), "");
  assert(await a.evaluate(async () => (await api.backupPlan()).hours === 12));
  await a.click("#backupNow");
  await says(a, "Backup saved.");
  await a.waitForFunction(() =>
    $("backupLast").textContent.includes("Last backup:"),
  );
  assert.equal(
    fs.readdirSync(dir).filter((f) => f.endsWith(".sugarbackup")).length >= 1,
    true,
  );
  await shot(a, "settings-backups");
  if (process.env.SHOT) {
    await apps[0].evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(900, 625),
    );
    for (const id of [
      "overview",
      "channels",
      "members",
      "bans",
      "invites",
      "activity",
      "look",
      "backups",
    ]) {
      await a.click("#adminTab-" + id);
      await shot(a, "settings-" + id + "-small");
    }
  }
  await close(a);
  await a.click("#exit");
  await a.getByText("Stop server").click();
  await a.waitForSelector("#home");
  // A saved template builds the next server
  await a.selectOption("#template", "saved/My crew");
  await a.fill("#port", "47961");
  await a.fill("#title", "Second");
  await a.click("#start");
  await joined(a);
  assert.deepEqual(
    await a.evaluate(() => [
      meta.text,
      meta.voice,
      meta.perms["text/moderators"],
      meta.afk,
      posts.length,
    ]),
    [
      ["general", "rules", "announcements", "moderators", "Plans-1"],
      ["Lounge", "Staff", "AFK"],
      { view: "Owner", send: "Owner" },
      { zone: "AFK", minutes: 5 },
      0,
    ],
  );
  console.log("Backup settings and saved templates passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

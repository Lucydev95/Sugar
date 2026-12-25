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
  await b.fill("#message", "unsent");
  await a.click("#channels button:has-text('gaming')");
  await a
    .locator("#members .person")
    .filter({ hasText: "Nova" })
    .click({ button: "right" });
  await click(a, "Mention in #gaming");
  assert.equal(await a.inputValue("#message"), "@Nova ");
  await a.keyboard.type("match at eight");
  await a.press("#message", "Enter");
  await b.waitForSelector("#channels .tagged");
  await b.keyboard.press("ControlOrMeta+k");
  await b.selectOption("#inboxMode", "Mentions");
  await b.waitForSelector(".inboxResult");
  await a.fill("#message", "@Novak <b>other</b>");
  await a.press("#message", "Enter");
  await b.waitForFunction(() => $("inboxCount").textContent === "2");
  assert.equal(await b.locator(".inboxResult").count(), 1);
  await b.selectOption("#inboxMode", "Unread");
  assert.equal(await b.locator(".inboxResult").count(), 2);
  assert.equal(await b.locator(".inboxResult b").count(), 0);
  await b.fill("#inboxQuery", "EIGHT");
  await a.locator('article [title="Edit"]').first().click();
  await a.fill("#content textarea", "@Nova match at nine");
  await click(a, "Save edit");
  await b.waitForSelector(".inboxResult", { state: "detached" });
  await b.fill("#inboxQuery", "nine");
  await b.click(".inboxResult");
  await b.waitForSelector("article.mentioned");
  assert.equal(await b.innerText("#channel"), "gaming");
  assert.equal(await b.inputValue("#message"), "");
  await b.fill("#message", "second");
  await b.click("#channels button:has-text('general')");
  assert.equal(await b.inputValue("#message"), "unsent");
  await b.click("#inbox");
  await a.locator('article [title="Pin"]').first().click();
  await b.selectOption("#inboxMode", "Pinned");
  await b.waitForSelector(".inboxResult");
  await a.locator('[aria-label="Delete message"]').first().click();
  await a.locator("#content .danger").click();
  await b.waitForSelector(".inboxResult", { state: "detached" });
  await close(b);
  await a.fill("#message", "another");
  await a.press("#message", "Enter");
  await b.waitForSelector("#inboxCount");
  await b.click("#inbox");
  await click(b, "Mark all read");
  assert(await b.isHidden("#inboxCount"));
  await close(b);
  await b.click("#channels button:has-text('gaming')");
  assert.equal(await b.inputValue("#message"), "second");
  await b.click("#exit");
  await b.waitForSelector("#home");
  assert(
    await b.evaluate(
      () => !drafts.size && !$("message").value && !pendingPosts.size,
    ),
  );
  console.log(
    "Inbox, mentions, filters, edits, deletion, unread state, drafts and session cleanup passed",
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const app of apps.reverse()) await app.close();
  });

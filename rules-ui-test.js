"use strict";
// Rules, reports and the Store version's settings, in the real window.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const apps = [];
const shot = (p, name) =>
  process.env.SHOTS &&
  p.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });
async function open(i, store) {
  const flag = path.resolve("tmp-store-flag.js");
  fs.writeFileSync(flag, "process.windowsStore = true;");
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(store && !process.env.EXE ? ["-r", flag] : []),
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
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
  await app.evaluate(({ shell }) => {
    globalThis.opened = [];
    shell.openExternal = async (url) => void globalThis.opened.push(url);
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return [p, () => app.evaluate(() => globalThis.opened)];
}
(async () => {
  const [a] = await open(1),
    [b, opened] = await open(2, true);
  await a.fill("#title", "The Hideout");
  await a.fill("#port", "47953");
  await a.click("#start");
  await a.waitForSelector("#room");
  const link = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", link);
  await b.click("#start");
  await b.waitForSelector("#room");
  await a.fill("#message", "buy cheap coins");
  await a.press("#message", "Enter");
  const post = b.locator("#posts article", { hasText: "buy cheap coins" });
  await b.waitForFunction(
    () => [...peers.values()][0]?.dc?.readyState === "open",
  );
  const flag = async () => {
    await post.hover();
    await post.locator('[title="Report"]').click();
    await b.waitForSelector("#reportReason");
  };
  // This one is about the owner, so it cannot go to the owner.
  await flag();
  assert.equal(await b.locator("#reportOwner").count(), 0);
  assert.match(
    await b.textContent("#reportLocal"),
    /own computers.*cannot see.*illegal, report it to the police/,
  );
  await b.selectOption("#reportReason", "Spam, scam or malware");
  await b.fill("#reportDetails", "Posts this every day");
  const email = async () => {
    await b.getByText("Email Sugar", { exact: true }).click();
    await b.waitForTimeout(300);
    return decodeURIComponent((await opened()).at(-1));
  };
  const mail = await email();
  assert.match(mail, /^mailto:.*Reason: Spam/s);
  assert.match(mail, /About: Mira \([0-9a-f]{8}\)/);
  assert(mail.includes("Message: buy cheap coins"));
  assert(mail.includes("Posts this every day"));
  await b.click("#reportMessage");
  assert(!(await email()).includes("cheap"));
  // Child safety: hotlines come first, and the message never goes along.
  await b.click("#reportMessage");
  assert((await email()).includes("cheap"));
  assert(await b.locator("#reportUrgent").isHidden());
  await b.selectOption("#reportReason", "Content that harms children");
  await b.locator("#reportUrgent").waitFor();
  assert(await b.locator("#reportMessage").isHidden());
  await shot(b, "report-child");
  const urgent = await email();
  assert(!urgent.includes("cheap"));
  assert.match(urgent, /not even as proof/);
  assert.match(urgent, /do not attach files or screenshots/);
  await b.getByText("Find a hotline", { exact: true }).click();
  assert.match((await opened()).at(-1), /^https:\/\/www\.inhope\.org\//);
  await b.click("#close");
  // About anyone else, it goes to the owner as a private message.
  await b.evaluate(() =>
    reportForm(modal("Report"), {
      name: "Kit",
      member: "0123456789abcdef",
      message: "rude words",
    }),
  );
  await b.fill("#reportDetails", "Please have a look");
  await shot(b, "report");
  await b.click("#reportOwner");
  await b.locator("#reportOwner", { hasText: "Sent" }).waitFor();
  await a.waitForFunction(() =>
    Object.values(book).some((c) =>
      c.messages?.some(
        (m) =>
          !m.mine &&
          m.text.includes("About: Kit (01234567)") &&
          m.text.includes("Message: rude words") &&
          m.text.includes("Please have a look"),
      ),
    ),
  );
  await b.click("#close");
  // Nobody reports themselves.
  const own = a.locator("#posts article", { hasText: "buy cheap coins" });
  await own.hover();
  assert.equal(await own.locator('[title="Report"]').count(), 0);

  await b.click("#options");
  await b.getByText("Network & updates", { exact: true }).click();
  // Electron ignores -r in an installed app, so only the source can pretend to
  // be the Store version.
  if (!process.env.EXE) {
    await b.getByText(/Installed · .*Microsoft Store keeps/).waitFor();
    assert.equal(await b.locator("#autoCheck").count(), 0);
    await shot(b, "store-updates");
    await b.getByText("Open Microsoft Store", { exact: true }).click();
    assert.match((await opened()).at(-1), /^ms-windows-store:/);
  }
  await b.click("#rules");
  await b.getByText(/Be kind/).waitFor();
  await shot(b, "rules");
  await b.getByText("Privacy", { exact: true }).click();
  assert.match((await opened()).at(-1), /privacy\.html$/);
  await a.click("#options");
  await a.getByText("Network & updates", { exact: true }).click();
  assert.equal(await a.locator("#autoCheck").count(), 1);
  assert.equal(await a.evaluate(() => api.store), false);
  console.log("Rules, reports and Store settings passed");
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.race([
      Promise.all(apps.map((x) => x.close().catch(() => {}))),
      new Promise((r) => setTimeout(r, 8000)),
    ]);
    process.exit();
  });

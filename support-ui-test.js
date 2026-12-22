"use strict";
// Settings with and without a donation link, in copies of the app. With EXE it
// checks the installed app instead, with whatever link that version ships.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-support-"));
const support = require("./app/support"),
  exe = process.env.EXE,
  page = exe ? support.link : "https://ko-fi.com/example",
  site = support.site(page);
function copyApp(name, link) {
  const copy = path.join(root, name);
  fs.cpSync("app", copy, { recursive: true });
  const file = path.join(copy, "support.js"),
    source = fs.readFileSync(file, "utf8"),
    changed = source.replace(
      /const link = ".*";/,
      () => "const link = " + JSON.stringify(link) + ";",
    );
  assert(changed.includes("const link = " + JSON.stringify(link)));
  fs.writeFileSync(file, changed);
  return copy;
}
async function open(name, link) {
  const app = await _electron.launch({
    executablePath: exe || process.cwd() + "/linux/electron",
    args: [
      ...(exe ? [] : [copyApp(name, link)]),
      "--no-sandbox",
      "--user-data-dir=" + path.join(root, name + "-data"),
    ],
    timeout: 30000,
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(15000);
    p.on("pageerror", (e) => {
      console.error(e);
      process.exitCode = 1;
    });
    await app.evaluate(({ BrowserWindow, shell }) => {
      BrowserWindow.getAllWindows()[0].setContentSize(900, 625);
      global.opened = [];
      shell.openExternal = async (url) => {
        if (global.broken) throw Error("No browser");
        global.opened.push(url);
      };
    });
    await p.click("#setupOptions");
    await p.waitForSelector("#save");
    return { app, p };
  } catch (e) {
    await app.close();
    throw e;
  }
}
async function without() {
  const none = await open("without", "");
  try {
    assert.equal(await none.p.locator("#support").count(), 0);
    assert.equal(await none.p.getByText("Support Sugar").count(), 0);
    // Even a direct request opens nothing.
    assert(await none.p.evaluate(() => api.donate().then(() => false, () => true)));
    assert.deepEqual(await none.app.evaluate(() => global.opened), []);
  } finally {
    await none.app.close();
  }
}
async function withLink() {
  const { app, p } = await open("with", page);
  try {
    // One row, inside the window, at the smallest size.
    const boxes = await p
      .locator(".savebar .actions button")
      .evaluateAll((all) =>
        all.map((b) => {
          const { top, left, right, height } = b.getBoundingClientRect();
          return { top, left, right, height, cut: b.scrollWidth > b.clientWidth };
        }),
      );
    assert.equal(boxes.length, 4);
    for (const [i, b] of boxes.entries()) {
      assert(!b.cut);
      assert(b.height < 45, "Button text wrapped");
      assert(Math.abs(b.top - boxes[0].top) < 2);
      if (i) assert(b.left >= boxes[i - 1].right);
    }
    if (process.env.SHOT)
      await p.screenshot({ path: path.join(process.env.SHOT, "support.png") });
    // The page cannot choose another address.
    await p.evaluate(() => api.donate("https://example.com/"));
    await p.click("#support");
    await p.getByText("Opened " + site + " in your browser.").waitFor();
    assert.deepEqual(await app.evaluate(() => global.opened), [page, page]);
    assert(await p.isVisible("#save"));
    if (process.env.SHOT)
      await p.screenshot({ path: path.join(process.env.SHOT, "opened.png") });
    await app.evaluate(() => (global.broken = true));
    await p.click("#support");
    await p.getByText("Could not open your browser. The page is " + page).waitFor();
  } finally {
    await app.close();
  }
}
(async () => {
  if (!exe || !page) await without();
  if (page) await withLink();
  console.log(
    "Support button passed" +
      (exe ? " in the installed app: " + (page || "no link, so hidden") : ""),
  );
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(root, { recursive: true, force: true }));

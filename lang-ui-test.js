"use strict";
// Opens the app in Hungarian and Polish and checks that no English text is
// left and that nothing is cut off. SHOTS=folder also saves pictures.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
let count = 0;
const apps = [],
  shots = process.env.SHOTS;
const books = { hu: require("./app/lang-hu"), pl: require("./app/lang-pl") };

async function open(language) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--lang=" + language,
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + "-" + ++count,
    ],
    env: {
      ...process.env,
      LANGUAGE: language,
      LC_ALL: language === "en" ? "C.UTF-8" : "",
    },
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.setDefaultTimeout(16000);
  p.failures = [];
  p.on("pageerror", (e) => p.failures.push(e.message));
  return p;
}

// Everything on screen that is one of the English texts or does not fit.
const look = (p, book) =>
  p.evaluate((book) => {
    // Sticker names stay as they are.
    const own = new Set([...Object.values(book), "brb"]);
    const english = [],
      cut = [];
    const top = document.querySelector("dialog[open]") || document.body;
    const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const box = n.parentElement;
      if (
        !box?.checkVisibility() ||
        /^(SCRIPT|STYLE|OPTION)$/.test(box.tagName)
      )
        continue;
      const text = n.data.trim();
      if (typeof book[text] === "string" && !own.has(text)) english.push(text);
    }
    for (const e of top.querySelectorAll("*"))
      for (const name of ["title", "placeholder", "aria-label"]) {
        const text = e.getAttribute(name);
        if (
          e.checkVisibility() &&
          typeof book[text] === "string" &&
          !own.has(text)
        )
          english.push(name + ": " + text);
      }
    for (const e of top.querySelectorAll(
      "button, label, h1, h2, h3, h4, legend, summary, .field, nav *",
    )) {
      if (
        !e.checkVisibility() ||
        e.matches(".avatar") ||
        !e.textContent.trim() ||
        e.closest("[hidden]")
      )
        continue;
      if (
        e.scrollWidth > e.clientWidth + 2 &&
        e.clientWidth > 0 &&
        getComputedStyle(e).display !== "inline"
      )
        cut.push(
          e.tagName +
            " " +
            e.textContent.trim().slice(0, 60) +
            " " +
            e.scrollWidth +
            ">" +
            e.clientWidth,
        );
    }
    if (top.scrollWidth > top.clientWidth + 2)
      cut.push("page is wider than the window");
    return { english: [...new Set(english)], cut: [...new Set(cut)] };
  }, book);

(async () => {
  const choose = async (p, language) => {
    await p.click("#setupOptions");
    await p.getByRole("button", { name: "Appearance" }).click();
    await p.selectOption("#language", language);
    await p.click("#save");
    await p.waitForFunction(
      (l) => document.documentElement.lang === l,
      language,
    );
    await p.waitForFunction(() => !document.querySelector("#start").disabled);
  };
  // Choosing a language in Settings.
  const first = await open("en");
  assert.equal(await first.textContent("#start"), "Create & host");
  await choose(first, "hu");
  assert.equal(await first.textContent("#start"), books.hu["Create & host"]);

  const problems = [];
  await Promise.all(
    Object.entries(books).map(async ([language, book]) => {
      const p = await open("en");
      await choose(p, language);
      const check = async (name) => {
        await p.waitForTimeout(250);
        const { english, cut } = await look(p, book);
        for (const x of english)
          problems.push(`${language} ${name}: English "${x}"`);
        for (const x of cut) problems.push(`${language} ${name}: cut ${x}`);
        if (shots)
          await p.screenshot({
            path: path.join(shots, language + "-" + name + ".png"),
          });
      };
      await check("start");
      await p.click("#join");
      await check("join");
      await p.click("#create");
      await p.fill("#nickname", "Mira");
      await p.fill("#title", "After Hours");
      await p.evaluate(
        (port) => (document.querySelector("#port").value = port),
        language === "hu" ? 45871 : 45872,
      );
      await p.click("#start");
      await p.waitForSelector("#room");
      await check("room");
      await p.fill("#message", "Hello #lounge");
      await p.press("#message", "Enter");
      await p.waitForSelector("article");
      await p.locator("[data-room]").first().click();
      await p.waitForFunction(() => users.every((u) => u.voice));
      await p.hover("article");
      await check("chat");
      // GIF search is only offered with a key. This one never leaves the app.
      await p.evaluate(() => {
        klipy.key = "test";
      });
      await p.fill("#message", "https://static.klipy.com/a.webp");
      await p.press("#message", "Enter");
      await p.waitForSelector(".klipyGif.asking");
      await check("gif");
      for (const id of [
        "invite",
        "manage",
        "options",
        "sounds",
        "smile",
        "addText",
        "me",
        "goLive",
        "share",
        "eventsNext",
      ]) {
        if (!(await p.isVisible("#" + id))) continue;
        await p.click("#" + id);
        await check(id);
        const tabs = p.locator(
          "#modal .tabs button, #modal [role=tab], #modal [id^=adminTab-]",
        );
        for (let i = 0; i < (await tabs.count()); i++) {
          if (!(await tabs.nth(i).isVisible())) continue;
          await tabs.nth(i).click();
          await check(id + "-" + i);
        }
        if (await p.isVisible("#modal")) await p.click("#close");
      }
      await p.click("#exit");
      await check("exit");
      assert.deepEqual(p.failures, []);
    }),
  );
  if (shots)
    fs.writeFileSync(path.join(shots, "problems.txt"), problems.join("\n"));
  assert.deepEqual(problems, []);
  console.log(
    "Language choice, texts and layout in Hungarian and Polish passed",
  );
})()
  .catch((e) => {
    console.log(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const a of apps) await a.close().catch(() => {});
  });

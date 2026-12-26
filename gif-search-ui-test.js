"use strict";
// GIF search between two real apps. A local server stands in for KLIPY, so this
// needs openssl and no internet.
const { _electron } = require("playwright"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process"),
  fs = require("node:fs"),
  https = require("node:https"),
  path = require("node:path");
const apps = [],
  asked = [];
let down = false,
  slow = "";
const shot = (p, name) =>
  process.env.SHOTS &&
  p.screenshot({ path: path.join(process.env.SHOTS, name + ".png") });

function standIn() {
  const dir = fs.mkdtempSync(path.resolve("tmp-klipy-"));
  const file = (name) => path.join(dir, name);
  execFileSync(
    "openssl",
    "req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=klipy.com -keyout"
      .split(" ")
      .concat(file("key"), "-out", file("cert")),
    { stdio: "ignore" },
  );
  const art = ["gg", "hype", "wow", "win", "hello", "love"].map((n) =>
    fs.readFileSync(path.join(__dirname, "app/gifs", n + ".gif")),
  );
  const server = https.createServer(
    { key: fs.readFileSync(file("key")), cert: fs.readFileSync(file("cert")) },
    async (req, res) => {
      const url = new URL(req.url, "https://" + req.headers.host);
      asked.push({ url, headers: req.headers });
      res.setHeader("Set-Cookie", "who=1; Secure; SameSite=None");
      if (url.host !== "api.klipy.com") {
        const n = Number(/-(\d+)-/.exec(url.pathname)?.[1]);
        res.setHeader("Content-Type", "image/gif");
        res.statusCode = url.pathname.includes("gone") ? 404 : 200;
        return res.end(res.statusCode === 200 ? art[n % art.length] : "");
      }
      if (down) return res.writeHead(500).end();
      const page = Number(url.searchParams.get("page")),
        q = url.searchParams.get("q") || "trending";
      if (q === slow) await new Promise((r) => setTimeout(r, 1500));
      const data = Array.from({ length: q === "zzz" ? 0 : 24 }, (_, i) => {
        const n = (page - 1) * 24 + i,
          at = (size) => ({
            webp: {
              url: `https://static${n % 3 || ""}.klipy.com/${encodeURIComponent(q)}-${n}-${size}.webp?t=1`,
            },
          });
        return {
          id: n,
          title: q + " " + n,
          type: "gif",
          file: { hd: at("hd"), md: at("md"), sm: at("sm"), xs: at("xs") },
        };
      });
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          result: true,
          data: { data, current_page: page, per_page: 24, has_next: page < 3 },
        }),
      );
    },
  );
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server.address().port)),
  );
}
async function open(i, port) {
  const app = await _electron.launch({
    executablePath: process.env.EXE || process.cwd() + "/linux/electron",
    args: [
      ...(process.env.EXE ? [] : ["app"]),
      "--no-sandbox",
      "--no-proxy-server",
      "--ignore-certificate-errors",
      `--host-resolver-rules=MAP *.klipy.com 127.0.0.1:${port}`,
      "--user-data-dir=" + process.cwd() + "/tmp" + process.pid + i,
    ],
    timeout: 30000,
  });
  apps.push(app);
  const p = await app.firstWindow();
  p.on("console", (m) => {
    if (m.type() === "error") console.log(i, m.text().slice(0, 200));
  });
  p.setDefaultTimeout(16000);
  p.on("pageerror", (e) => {
    console.log(i, e.stack);
    process.exitCode = 1;
  });
  await p.fill("#nickname", ["", "Mira", "Nova"][i]);
  return p;
}
const setKey = async (app, p, key) => {
  await app.evaluate((_, key) => {
    const { _cache } = process.mainModule.require("node:module"),
      file = Object.keys(_cache).find((f) => /[\\/]klipy\.js$/.test(f));
    _cache[file].exports.key = key;
  }, key);
  await p.evaluate((key) => void (klipy.key = key), key);
};
const loaded = (p, where) =>
  p.waitForFunction((s) => {
    const img = document.querySelector(s + " img");
    return img?.complete && img.naturalWidth > 0;
  }, where);
const calls = (name) =>
  asked.filter(
    (r) => r.url.host === "api.klipy.com" && r.url.pathname.endsWith(name),
  );
const pictures = () => asked.filter((r) => r.url.host !== "api.klipy.com");

(async () => {
  const port = await standIn();
  const a = await open(1, port),
    b = await open(2, port);
  await a.fill("#title", "The Hideout");
  await a.fill("#port", "47961");
  await a.click("#start");
  await a.waitForSelector("#room");
  const link = await a.evaluate(() =>
    host.invite.replace(/\/\/[^:]+/, "//127.0.0.1"),
  );
  await b.click("#join");
  await b.fill("#url", link);
  await b.click("#start");
  await b.waitForSelector("#room");

  // Without a key there is no search, no setting, and links stay links.
  await setKey(apps[0], a, "");
  await setKey(apps[1], b, "");
  await a.click("#library");
  assert.equal(await a.getByRole("tab", { name: "GIF search" }).count(), 0);
  await a.click("#close");
  await a.fill("#message", "https://static.klipy.com/plain-1-md.webp");
  await a.press("#message", "Enter");
  await b.getByText("plain-1-md.webp").waitFor();
  assert.equal(await b.locator(".klipyGif").count(), 0);
  assert.equal((await a.evaluate(() => api.gifSearch({}))).problem, "off");
  await a.click("#options");
  await a.getByText("Network & updates", { exact: true }).click();
  assert.equal(await a.locator("#klipy").count(), 0);
  await a.click("#close");
  assert.equal(asked.length, 0);

  await setKey(apps[0], a, "test-key");
  await setKey(apps[1], b, "test-key");
  // Nothing goes to KLIPY before the person says yes.
  await a.click("#library");
  await a.waitForSelector("#gifsOn");
  await shot(a, "question");
  assert(await a.isDisabled("#emojiSearch"));
  assert.match(await a.innerText(".gifNotice"), /KLIPY may.*statistics and ads/);
  assert.equal((await a.innerText("#gifsOn")).trim(), "Accept and turn on");
  await a.waitForTimeout(400);
  assert.equal(asked.length, 0, "asked before a yes");
  await a.click("#gifsOn");
  await a.waitForFunction(
    () => document.querySelectorAll(".gifCell").length >= 24,
  );
  await loaded(a, ".gifCell");
  assert.equal(
    calls("/gifs/trending")[0].url.pathname,
    "/api/v1/test-key/gifs/trending",
  );
  assert.equal(
    await a.getAttribute("#emojiSearch", "placeholder"),
    "Search KLIPY",
  );
  assert(await a.getByText("Powered by KLIPY").isVisible());
  await shot(a, "trending");

  // Typing asks once, and a late answer to older words is dropped.
  slow = "cat";
  await a.click("#emojiSearch");
  await a.keyboard.type("cat", { delay: 40 });
  await a.waitForTimeout(700);
  await a.fill("#emojiSearch", "facepalm");
  await a.waitForSelector('.gifCell[aria-label="facepalm 0"]');
  await a.waitForTimeout(1500);
  assert.equal(await a.locator('.gifCell[aria-label^="cat"]').count(), 0);
  assert.deepEqual(
    [...new Set(calls("/gifs/search").map((r) => r.url.searchParams.get("q")))],
    ["cat", "facepalm"],
  );
  for (const r of calls("/gifs/search"))
    assert.equal(r.url.searchParams.get("content_filter"), "high");
  // Enter never sends a GIF. Scrolling brings more, in KLIPY's order.
  await a.press("#emojiSearch", "Enter");
  assert(await a.evaluate(() => $("modal").open));
  await a.hover(".emojiList");
  await a.mouse.wheel(0, 5000);
  await a.waitForSelector('.gifCell[aria-label="facepalm 30"]');
  assert.deepEqual(
    await a.evaluate(() =>
      [...document.querySelectorAll(".gifCell")]
        .slice(0, 30)
        .map((c) => c.getAttribute("aria-label")),
    ),
    Array.from({ length: 30 }, (_, i) => "facepalm " + i),
  );
  await shot(a, "search");
  // Changes in the room do not ask again.
  const before = calls("").length;
  await a.evaluate(() => openPickers.forEach((refresh) => refresh()));
  await a.waitForTimeout(300);
  assert.equal(calls("").length, before);
  assert(await a.locator('.gifCell[aria-label="facepalm 30"]').count());

  await a.fill("#emojiSearch", "zzz");
  await a.getByText("Nothing found.").waitFor();
  down = true;
  await a.fill("#emojiSearch", "dance");
  await a.getByText(/KLIPY could not be reached/).waitFor();
  down = false;
  await a.getByText("Try again", { exact: true }).click();
  await a.waitForSelector('.gifCell[aria-label="dance 1"]');
  // The keyboard reaches a GIF. A half-written message stays.
  await a.evaluate(() => ($("message").value = "half a thought"));
  await a.press("#emojiSearch", "ArrowDown");
  await a.keyboard.press("ArrowRight");
  await a.keyboard.press("Enter");
  assert(!(await a.evaluate(() => $("modal").open)));
  assert.equal(await a.inputValue("#message"), "half a thought");
  await loaded(a, "#posts .klipyGif");
  await a.fill("#message", "");

  // The reader has not agreed, so nothing loads until they do.
  const ask = b.locator("#posts .klipyGif.asking");
  await ask.first().waitFor();
  assert.match(await ask.first().innerText(), /KLIPY may track/);
  const seen = pictures().length;
  await b.waitForTimeout(400);
  assert.equal(pictures().length, seen);
  await shot(b, "asking");
  // In a low window too, the chat stays at the newest message when a GIF opens.
  await apps[1].evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setBounds({ width: 1024, height: 680 }),
  );
  await b.waitForFunction(() => innerHeight < 700);
  const fromEnd = () =>
    b.evaluate(() => {
      const f = $("feed");
      return f.scrollHeight - f.scrollTop - f.clientHeight;
    });
  await ask.first().getByText("Show", { exact: true }).click();
  await loaded(b, "#posts .klipyGif");
  assert.equal(await b.evaluate(() => prefs.klipy), null);
  await b.evaluate(() => render(true));
  await ask.first().getByText("Always show", { exact: true }).click();
  assert.equal(await ask.count(), 0);
  assert((await fromEnd()) < 45, "away from the newest message");
  await loaded(b, "#posts .klipyGif");
  assert.equal(
    await b.evaluate(() => JSON.parse(localStorage.sugarPrefs).klipy),
    true,
  );
  assert(
    await b.locator("#posts .klipyGif > small").first().isVisible(),
    "KLIPY wants to be named",
  );
  await shot(b, "chat");
  // A picture that is gone says so. Quotes and alerts show words, not addresses.
  await a.fill("#message", "https://static.klipy.com/gone-1-md.webp");
  await a.press("#message", "Enter");
  await b.getByText("This GIF could not be loaded.").first().waitFor();
  assert.equal(
    await b.evaluate(() => replyLine(posts.at(-1)).textContent),
    "Replying to Mira · Sent a GIF",
  );
  assert.equal(
    await b.evaluate(() => snippet(posts.at(-1).text, []).textContent),
    "Sent a GIF",
  );
  // Reduced motion shows the first frame, and pointing at it plays it.
  await b.evaluate(() => document.documentElement.classList.add("quiet"));
  const still = "#posts article:nth-child(1) .gifPicture.still canvas";
  await b.waitForSelector(still);
  assert(await b.evaluate((s) => document.querySelector(s).width > 1, still));
  await b.locator("#posts .gifPicture").first().hover();
  await b.waitForFunction((s) => !document.querySelector(s), still);
  await b.mouse.move(5, 5);
  await b.waitForSelector(still);
  await b.evaluate(() => document.documentElement.classList.remove("quiet"));
  await b.waitForFunction((s) => !document.querySelector(s), still);

  // The setting turns it off again, for the picker and for what others send.
  await b.click("#options");
  await b.getByText("Network & updates", { exact: true }).click();
  assert(await b.isChecked("#klipy"));
  await b.locator("#klipy").scrollIntoViewIfNeeded();
  await shot(b, "setting");
  await b.uncheck("#klipy");
  await b.click("#save");
  await ask.first().waitFor();
  assert.equal(await ask.first().getByText("Always show").count(), 0);
  await b.click("#library");
  assert.equal(await b.getByRole("tab", { name: "GIF search" }).count(), 0);
  await b.click("#close");
  // A yes from 1.3.0, which did not say that KLIPY may track, is asked again.
  for (const [told, kept] of [[undefined, null], [true, true]]) {
    await b.evaluate((klipyTold) => {
      const saved = { ...prefs, klipy: true, klipyTold };
      localStorage.sugarPrefs = JSON.stringify(saved);
    }, told);
    await b.reload();
    await b.waitForSelector("#nickname");
    assert.equal(await b.evaluate(() => prefs.klipy), kept);
  }
  // Refusing in the picker removes the search from it.
  await a.evaluate(() => {
    prefs.klipy = null;
    gifChoiceChanged();
  });
  await a.click("#library");
  await a.click("#gifsOff");
  assert.equal(await a.getByRole("tab", { name: "GIF search" }).count(), 0);
  assert(!(await a.isDisabled("#emojiSearch")));
  await a.fill("#emojiSearch", "hello");
  assert(await a.locator(".cell").count());

  // KLIPY never learns who someone is.
  for (const { url, headers } of asked) {
    assert(!headers.cookie, "cookie sent to " + url.host);
    assert(!headers.referer);
    assert(!url.searchParams.has("customer_id"));
    assert(!/Mira|Nova|Hideout/.test(url.href + JSON.stringify(headers)));
  }
  console.log("GIF search, sending, asking first and turning off passed", {
    searches: calls("").length,
    pictures: pictures().length,
  });
})()
  .catch(async (e) => {
    console.error(
      e,
      asked.slice(-3).map((r) => r.url.href),
    );
    for (const [i, app] of apps.entries())
      await shot(app.windows()[0], "failed-" + (i + 1))?.catch(() => {});
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.race([
      Promise.all(apps.map((x) => x.close().catch(() => {}))),
      new Promise((r) => setTimeout(r, 8000)),
    ]);
    process.exit();
  });

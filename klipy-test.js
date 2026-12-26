"use strict";
// GIF search without a window: addresses, answers, and what may be loaded.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path");
const klipy = require("./app/klipy");
const ownKey = klipy.key;

const good = "https://static.klipy.com/ii/a1/b2/facepalm.webp?x=1&y=%20";
assert.equal(klipy.picture(good), good, "kept exactly as it came");
assert(klipy.picture("https://static2.klipy.com/a.gif"));
for (const bad of [
  undefined,
  "",
  "look " + good,
  good + " wow",
  good + "\n" + good,
  "http://static.klipy.com/a.gif",
  "https://static.klipy.com:8443/a.gif",
  "https://me@static.klipy.com/a.gif",
  "https://static.klipy.com.example.org/a.gif",
  "https://example.org/static.klipy.com/a.gif",
  "https://static.klipy.com\\@example.org/a.gif",
  "https://klipy.com/gifs/a",
  "https://static.klipy.com/" + "a".repeat(600),
])
  assert.equal(klipy.picture(bad), "", String(bad));

const search = new URL(klipy.address("k/y", { query: " cat & dog ", page: 2 }));
assert.equal(search.origin, "https://api.klipy.com");
assert.equal(search.pathname, "/api/v1/k%2Fy/gifs/search");
assert.deepEqual(Object.fromEntries(search.searchParams), {
  page: "2",
  per_page: "24",
  content_filter: "high",
  format_filter: "webp",
  q: "cat & dog",
});
const trending = new URL(klipy.address("k", { query: "", page: "x" }));
assert.equal(trending.pathname, "/api/v1/k/gifs/trending");
assert.equal(trending.searchParams.get("page"), "1");
assert(!trending.searchParams.has("q"));

const item = (title, sizes) => ({
  title,
  file: Object.fromEntries(
    sizes.map((s) => [
      s,
      { webp: { url: `https://static.klipy.com/${title}-${s}.webp` } },
    ]),
  ),
});
const read = klipy.results({
  result: true,
  data: {
    data: [
      item("b", ["hd", "md", "sm", "xs"]),
      item("a", ["hd"]),
      { type: "ad", content: "<b>" },
      null,
      { title: 5, file: { md: { webp: { url: "https://example.org/x" } } } },
    ],
    has_next: true,
  },
});
assert.deepEqual(read, {
  items: [
    {
      title: "b",
      small: "https://static.klipy.com/b-sm.webp",
      url: "https://static.klipy.com/b-md.webp",
    },
    {
      title: "a",
      small: "https://static.klipy.com/a-hd.webp",
      url: "https://static.klipy.com/a-hd.webp",
    },
  ],
  more: true,
});
for (const bad of [null, {}, { result: false }, { result: true, data: {} }])
  assert.throws(() => klipy.results(bad), /Unexpected/);

(async () => {
  let ask,
    filter,
    answer,
    asked = 0;
  klipy.install((name, fn) => name === "gifSearch" && (ask = fn), {
    net: {
      fetch: async (url, options) => {
        asked++;
        assert.equal(options.credentials, "omit");
        return answer(url);
      },
    },
    session: {
      defaultSession: {
        webRequest: { onHeadersReceived: (_, fn) => (filter = fn) },
      },
    },
  });
  klipy.key = "";
  assert.deepEqual(await ask({ query: "x" }), { problem: "off" });
  assert.equal(asked, 0, "no key, no contact");
  klipy.key = "secret";
  answer = () => ({ ok: false, status: 429 });
  assert.deepEqual(await ask({ query: "x" }), { problem: "busy" });
  answer = (url) => {
    throw Error("no route to " + url);
  };
  assert.deepEqual(await ask(), { problem: "failed" }, "the key stays inside");
  answer = () => ({ ok: true, status: 200, json: async () => ({}) });
  assert.deepEqual(await ask({}), { problem: "failed" });
  filter(
    { responseHeaders: { "Set-Cookie": ["id=1"], "content-type": ["x"] } },
    ({ responseHeaders }) =>
      assert.deepEqual(responseHeaders, { "content-type": ["x"] }),
  );
  klipy.key = ownKey;

  // The page may load pictures from exactly these places.
  const html = fs.readFileSync(path.join(__dirname, "app/index.html"), "utf8"),
    images = /img-src ([^;]+);/.exec(html)[1].split(" ").slice(3);
  assert.deepEqual(images, [
    "https://static.klipy.com",
    "https://static1.klipy.com",
    "https://static2.klipy.com",
  ]);
  for (const origin of images) assert(klipy.picture(origin + "/a.webp"));
  // A key needs the privacy page to say so.
  for (const name of ["privacy", "privacy.hu", "privacy.pl"]) {
    const page = path.join(__dirname, "docs", name + ".html");
    if (ownKey && fs.existsSync(page))
      assert(fs.readFileSync(page, "utf8").includes("KLIPY"), page);
  }
  console.log("GIF search passed" + (ownKey ? "" : " (no key: search hidden)"));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

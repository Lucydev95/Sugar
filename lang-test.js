"use strict";
// Every text of the app has a Hungarian and a Polish version, and no
// translation is left over from a text that is gone.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const books = { hu: require("./app/lang-hu"), pl: require("./app/lang-pl") };
const files = fs
  .readdirSync("app")
  .filter((name) => name.endsWith(".js") && !name.startsWith("lang"));
const sources = files.map((name) => fs.readFileSync("app/" + name, "utf8"));
const page = fs.readFileSync("app/index.html", "utf8");
const literal =
  String.raw`("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|` + "`[^`$]*`)";
const value = (code) => Function("return " + code)();

// Texts in the code.
const used = new Set(["{0} and {1}"]);
for (const source of sources) {
  for (const m of source.matchAll(RegExp(String.raw`\btr\(\s*` + literal, "g")))
    used.add(value(m[1]));
  for (const m of source.matchAll(
    RegExp(
      String.raw`\btr\.count\(\s*[^;"]*?,\s*` +
        literal +
        String.raw`,\s*` +
        literal,
      "g",
    ),
  ))
    used.add(value(m[1]) + "|" + value(m[2]));
}
assert.ok(used.size > 1700, "Found only " + used.size + " texts");

// Texts in the page.
const own = new Set(["-Sugar-", "GIF", "sugar://…"]);
const body = page.slice(page.indexOf("<body"));
for (const m of body.matchAll(/(?:title|placeholder|aria-label)="([^"]+)"/g))
  used.add(m[1]);
for (const m of body.replace(/<!--[^]*?-->/g, "").matchAll(/>([^<]+)</g)) {
  const text = m[1].trim().replace(/\s+/g, " ").replaceAll("&amp;", "&");
  if (/[A-Za-z]{2}/.test(text)) used.add(text);
}
for (const text of own) used.delete(text);

const marks = (text) => [...new Set(text.match(/\{\d+\}/g))].sort().join();
const edges = (text) =>
  text.match(/^\s*/)[0].length + "," + text.match(/\s*$/)[0].length;
for (const [language, book] of Object.entries(books)) {
  const missing = [...used].filter((key) => !Object.hasOwn(book, key));
  assert.deepEqual(missing, [], "Not translated: " + language);
  for (const [key, text] of Object.entries(book)) {
    const plural = Array.isArray(text);
    if (plural) assert.equal(text.length, 3, key);
    for (const one of plural ? text : [text]) {
      assert.ok(one.trim(), key);
      const english = key.includes("|") ? key.split("|")[1] : key;
      // "Add my posted clip" needs no number when it is one.
      if (!plural || one !== text[0])
        assert.equal(marks(one), marks(english), key);
      if (!/^\s*,/.test(one))
        assert.equal(edges(one), edges(english), language + ": " + key);
    }
  }
}
assert.deepEqual(Object.keys(books.hu), Object.keys(books.pl));

// The rest are texts that tr.said looks up: errors of the host and names in lists.
const host = fs.existsSync("core/src")
  ? fs
      .readdirSync("core/src")
      .map((name) => fs.readFileSync("core/src/" + name, "utf8"))
  : null;
if (host) {
  const all = [...sources, ...host, page]
    .join("\n")
    .replace(/\\\n\s*/g, "")
    .replaceAll('\\"', '"')
    .toLowerCase();
  const gone = Object.keys(books.hu).filter(
    (key) =>
      !used.has(key) && !all.includes(key.split("{0}")[0].trim().toLowerCase()),
  );
  assert.deepEqual(gone, [], "No longer used");
}

// New texts that nobody wrapped in tr(). These are names and samples, and the
// words KLIPY asks for.
const names = new Set([
  "Powered by KLIPY",
  "panelReset",
  "row",
  "GIF",
  "LIVE",
  "# hangout",
  "# plans",
]);
const bare = [];
for (const [i, source] of sources.entries())
  for (const m of source.matchAll(
    RegExp(
      String.raw`\b(notice\(|modal\(|button\(\s*[\w$.()"]+,|el\(\s*"(?:p|h\d|label|small|span|legend|summary)",)\s*` +
        literal,
      "g",
    ),
  )) {
    const text = value(m[2]);
    if (/[A-Za-z]{3}/.test(text) && !/^-?Sugar/.test(text) && !names.has(text))
      bare.push(files[i] + ": " + text);
  }
assert.deepEqual(bare, [], "Not wrapped in tr()");

// The main process: the saved choice wins over the computer's language.
const tr = require("./app/lang");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sugar-lang-"));
let computer = "de-DE";
const choose = tr.main({ getLocale: () => computer }, dir);
assert.equal(tr.language, "en");
assert.equal(tr("Quit"), "Quit");
computer = "hu-HU";
assert.equal(tr("Quit"), "Kilépés");
assert.equal(tr.locale, undefined);
choose("pl");
assert.equal(fs.readFileSync(path.join(dir, "language"), "utf8"), "pl");
assert.equal(tr("Quit"), "Zakończ");
assert.equal(tr.locale, "pl-PL");
assert.deepEqual(
  [1, 2, 5, 12, 22, 25].map((n) => tr.count(n, "{0} vote", "{0} votes")),
  ["1 głos", "2 głosy", "5 głosów", "12 głosów", "22 głosy", "25 głosów"],
);
assert.equal(tr.list(["a", "b", "c"]), "a, b i c");
assert.equal(tr.said("Wrong password"), "Błędne hasło");
assert.equal(tr.said("A name nobody translated"), "A name nobody translated");
assert.equal(
  tr.said("Backup failed (Sugar is closing.)."),
  "Kopia zapasowa nie powiodła się (Sugar się zamyka.).",
);
// A value that looks like a mark stays as it is.
assert.equal(tr("Join {0}", "{0} $&"), "Dołącz: {0} $&");
// The website has the rules and the privacy policy in each language.
const { address } = require("./app/pages");
assert.match(address("rules"), /\/rules\.pl\.html$/);
assert.match(address("hotlines"), /inhope\.org/);
choose("../x");
assert.equal(tr.language, "hu");
choose("en");
assert.equal(tr("Quit"), "Quit");
fs.rmSync(dir, { recursive: true });
console.log("Languages: " + used.size + " texts in Hungarian and Polish.");

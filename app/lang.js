"use strict";
// The language of the app. The English text is the key: tr("Save clip").
// Changing parts are numbered: tr("Join {0}", name). A text without an entry in
// lang-hu.js or lang-pl.js stays English, and lang-test.js reports it.
// Never translate what goes to other people's computers, such as channel names,
// roles and the type of a request, or what the code compares.
const tr = (() => {
  const inWindow = typeof module === "undefined";
  const languages = { en: "English", hu: "Magyar", pl: "Polski" };
  const books = {};
  const book = (language) =>
    (books[language] ??= inWindow
      ? { en: {}, hu: hungarian, pl: polish }[language]
      : language === "en"
        ? {}
        : require("./lang-" + language));
  const supported = (tag) => {
    const short = String(tag || "")
      .toLowerCase()
      .split(/[-_]/)[0];
    return Object.hasOwn(languages, short) ? short : "";
  };

  // The person's choice, or else the language of the computer.
  let choice = () => "",
    system = () => "";
  if (inWindow) {
    try {
      const saved = JSON.parse(localStorage.sugarPrefs || "{}").language;
      choice = () => supported(saved);
    } catch {}
    system = () => navigator.language;
  }
  const current = () => choice() || supported(system()) || "en";

  const fill = (text, values) =>
    text.replace(/\{(\d+)\}/g, (all, i) => (i in values ? values[i] : all));
  const find = (text) => {
    const words = book(current());
    return Object.hasOwn(words, text) ? words[text] : undefined;
  };
  function tr(text, ...values) {
    return fill(find(text) ?? text, values);
  }
  // Polish has three forms, such as 1 głos, 2 głosy and 5 głosów.
  const polishForm = new Intl.PluralRules("pl");
  tr.count = (n, one, many, ...values) => {
    const found = find(one + "|" + many);
    const text = Array.isArray(found)
      ? found[{ one: 0, many: 2 }[polishForm.select(n)] ?? 1]
      : (found ?? (n === 1 ? one : many));
    return fill(text, [n, ...values]);
  };
  // Text that was made elsewhere, such as an error from the host. Only texts
  // in the lists change, so names and messages stay as they are.
  tr.said = (text) => {
    if (typeof text !== "string") return text;
    const whole = find(text);
    if (typeof whole === "string") return whole;
    const words = book(current());
    for (const start of [
      "Backup failed (",
      "Backup settings could not be saved. ",
    ]) {
      const key = Object.keys(words).find((k) => k.startsWith(start));
      if (!key || !text.startsWith(start)) continue;
      const end = key.slice(start.length + 3),
        rest = text.slice(start.length, text.length - end.length);
      return fill(words[key], [tr.said(rest)]);
    }
    return text;
  };
  tr.list = (items) =>
    items.length < 2
      ? items.join("")
      : tr("{0} and {1}", items.slice(0, -1).join(", "), items.at(-1));
  // Translates a page that has only Sugar's own texts in it.
  tr.page = (page) => {
    page.documentElement.lang = current();
    if (current() === "en") return;
    const walk = page.createTreeWalker(page.documentElement, 5);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.nodeType === 3) {
        const text = n.data.trim().replace(/\s+/g, " ");
        if (text && find(text)) n.data = tr(text);
      } else
        for (const name of ["title", "placeholder", "aria-label"])
          if (n.hasAttribute(name))
            n.setAttribute(name, tr(n.getAttribute(name)));
    }
  };
  tr.languages = languages;
  // For dates. Empty while the language matches the computer's.
  Object.defineProperty(tr, "locale", {
    get: () =>
      !choice() || choice() === supported(system())
        ? undefined
        : { en: "en-GB", hu: "hu-HU", pl: "pl-PL" }[choice()],
  });
  Object.defineProperty(tr, "language", { get: current });

  // The main process has menus and dialogs of its own. They can be needed when
  // no window works, so the choice is also kept in a file.
  tr.main = (app, folder) => {
    const file = require("node:path").join(folder, "language");
    let saved;
    choice = () => {
      try {
        saved ??= require("node:fs").readFileSync(file, "utf8");
      } catch {
        saved = "";
      }
      return supported(saved);
    };
    system = () => app.getLocale?.();
    return (next) => {
      next = supported(next);
      if (next === choice()) return;
      saved = next;
      require("node:fs").writeFileSync(file, next);
    };
  };
  if (inWindow) tr.page(document);
  return tr;
})();
if (typeof module !== "undefined") module.exports = tr;

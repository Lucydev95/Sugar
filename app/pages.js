"use strict";
// Opens pages outside Sugar. The window can only choose from this list.
const tr = require("./lang");
const site = "https://lucydev95.github.io/Sugar/";
const pages = {
  rules: site + "rules.html",
  privacy: site + "privacy.html",
  klipy: "https://klipy.com/support/privacy-policy",
  hotlines: "https://www.inhope.org/what-we-do/how-to-report",
  store: "ms-windows-store://downloadsandupdates",
};
// The rules and the privacy page also exist as rules.hu.html and so on.
const address = (name) =>
  tr.language !== "en" && pages[name].startsWith(site)
    ? pages[name].replace(/\.html$/, "." + tr.language + ".html")
    : pages[name];
function mail({ to, text }) {
  if (!/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(to)) throw Error("Unknown address");
  return (
    "mailto:" +
    to +
    "?subject=" +
    encodeURIComponent("Sugar report") +
    "&body=" +
    encodeURIComponent(String(text).slice(0, 1700).replace(/\n/g, "\r\n"))
  );
}
function install(handle, shell) {
  handle("openPage", (name) => {
    if (!Object.hasOwn(pages, name)) throw Error("Unknown page");
    return shell.openExternal(address(name));
  });
  handle("mailReport", (input) => shell.openExternal(mail(input)));
}
module.exports = { address, install, mail, pages };

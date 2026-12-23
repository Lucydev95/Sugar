"use strict";
// The donation page. Settings shows its button only while a link is set here.
// After changing it, support-test.js names the other places that need it.
const support = (() => {
  const link = "https://ko-fi.com/sugarchat";
  // The page's name for the person clicking, such as "ko-fi.com".
  function site(url = link) {
    try {
      const { protocol, hostname, username, password } = new URL(url);
      if (protocol !== "https:" || username || password) return "";
      return hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  }
  // The window only asks. Which page opens is decided here.
  function install(handle, { shell }) {
    handle("donate", () => {
      if (!site()) throw Error(tr("No donation page"));
      return shell.openExternal(link);
    });
  }
  return { link, site, install };
})();
if (typeof module !== "undefined") module.exports = support;

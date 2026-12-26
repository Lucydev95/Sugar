"use strict";
// GIF search by KLIPY, an outside company. Without a key, Sugar has no GIF search
// and never contacts KLIPY.
const klipy = (() => {
  // The key from partner.klipy.com, made only for Sugar. Everyone who has
  // Sugar can read it, because each app asks KLIPY itself.
  const key =
    "Zp5TyZAe2JVdP1knoSwz606s13Qo8P9xdlmscEnEOjYGaMIGoubKnL50B3YoAN6a";
  const hosts = ["static", "static1", "static2"].map((h) => h + ".klipy.com");
  // The address of a picture, unchanged, or "" for anything not from KLIPY.
  function picture(text) {
    if (
      typeof text !== "string" ||
      !/^https:\/\/[\x21-\x5b\x5d-\x7e]{1,500}$/.test(text)
    )
      return "";
    try {
      const { hostname, port, username, password } = new URL(text);
      return hosts.includes(hostname) && !port && !username && !password
        ? text
        : "";
    } catch {
      return "";
    }
  }
  // Items come as { title, file: { md: { webp: { url } } } }, in several sizes.
  function results(answer) {
    const data = answer?.result === true && answer.data;
    if (!Array.isArray(data?.data)) throw Error("Unexpected answer from KLIPY");
    const items = [];
    for (const item of data.data) {
      const sized = (...sizes) =>
        sizes.map((s) => picture(item?.file?.[s]?.webp?.url)).find(Boolean);
      const small = sized("sm", "xs", "md", "hd"),
        url = sized("md", "sm", "hd", "xs");
      if (url)
        items.push({
          title: typeof item.title === "string" ? item.title.slice(0, 120) : "",
          small,
          url,
        });
    }
    return { items, more: data.has_next === true };
  }
  function address(key, { query, page }) {
    const text = String(query ?? "")
      .trim()
      .slice(0, 100);
    const params = new URLSearchParams({
      page: Number.isInteger(page) && page > 0 ? page : 1,
      per_page: 24,
      // The strictest level.
      content_filter: "high",
      format_filter: "webp",
    });
    if (text) params.set("q", text);
    return (
      "https://api.klipy.com/api/v1/" +
      encodeURIComponent(key) +
      (text ? "/gifs/search?" : "/gifs/trending?") +
      params
    );
  }
  function install(handle, { net, session }) {
    // KLIPY gets no way to recognise someone by a cookie.
    session.defaultSession.webRequest.onHeadersReceived(
      { urls: ["https://*.klipy.com/*"] },
      ({ responseHeaders }, done) => {
        for (const name of Object.keys(responseHeaders || {}))
          if (name.toLowerCase() === "set-cookie") delete responseHeaders[name];
        done({ responseHeaders });
      },
    );
    // Errors never carry the address, because the key is part of it.
    handle("gifSearch", async (input) => {
      if (!klipy.key) return { problem: "off" };
      try {
        const answer = await net.fetch(address(klipy.key, input || {}), {
          credentials: "omit",
          signal: AbortSignal.timeout(12000),
        });
        if (answer.status === 429) return { problem: "busy" };
        if (!answer.ok) return { problem: "failed" };
        return results(await answer.json());
      } catch {
        return { problem: "failed" };
      }
    });
  }
  return { key, picture, results, address, install };
})();
if (typeof module !== "undefined") module.exports = klipy;

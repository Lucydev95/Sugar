const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const { pack, unpack, deepLink } = require("./app/internet");
for (let i = 0; i < 100; i++) {
  const key = crypto.randomBytes(32).toString("hex"),
    secret = crypto.randomBytes(32).toString("hex"),
    pin = crypto.randomBytes(32).toString("hex").toUpperCase(),
    relay = i % 4;
  const local = "sugar://localhost:47820/" + pin + "/" + secret;
  const url = pack({ key, relay }, local);
  const raw = "sugar://join/" + url.slice(-130);
  for (const link of [url, raw]) {
    assert.deepEqual(unpack(link), { key, secret, pin, relay });
    for (const bad of [
      link + "?a",
      link.slice(0, -1),
      link + "/",
      link.replace("://", "://else/"),
      "x" + link,
      link + "%0a",
      local,
    ])
      assert(!unpack(bad));
  }
  assert.equal(deepLink(["app.exe", "--", raw]), raw);
  assert(!deepLink(["app.exe", local]));
}
assert(!unpack("sugar://join/" + Buffer.alloc(97, 5).toString("base64url")));
console.log("Invite round trips, validation and protocol filtering passed");

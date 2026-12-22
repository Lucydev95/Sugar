"use strict";
// The donation link, and the places outside the app that must match it.
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const support = require("./app/support");

assert.equal(support.site("https://ko-fi.com/example"), "ko-fi.com");
assert.equal(support.site("https://www.paypal.com/x"), "paypal.com");
for (const bad of [
  "",
  "ko-fi.com/example",
  "http://ko-fi.com/example",
  "https://ko-fi.com@example.com/",
  "file:///etc/passwd",
  "javascript:alert(1)",
])
  assert.equal(support.site(bad), "", bad);

const read = (file) =>
  fs.existsSync(__dirname + file) ? fs.readFileSync(__dirname + file, "utf8") : "";
const readme = read("/README.md"),
  funding = read("/.github/FUNDING.yml");
if (support.link) {
  assert(support.site(), "app/support.js needs a full https:// link");
  assert(
    readme.includes("](" + support.link + ")"),
    "README.md needs a link to " + support.link,
  );
  assert(
    funding.includes(support.link),
    '.github/FUNDING.yml needs: custom: ["' + support.link + '"]',
  );
  console.log("Donation link passed: " + support.link);
} else {
  assert(!funding, "FUNDING.yml has a link but app/support.js does not");
  console.log("Donation link passed: none set, so Settings hides the button");
}

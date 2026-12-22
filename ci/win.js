// Temporary: runs a group of tests against the installed Windows app and keeps going after failures.
const { spawnSync } = require("node:child_process");
const groups = {
  logic: "admin backup party robustness privacy core server transfer social-history record hardware codec consent cleanup effects devices cutoff golive-logic matrix platform updater invite",
  retry1: "server devices golive",
  retry2: "clips clips-ui media-route",
  retry3: "music",
  retry4: "listen",
  ui1: "admin-ui recovery rooms social inbox appearance",
  ui2: "party-ui music listen voice private-ui controller protocol",
  ui3: "clips clips-ui previews performance golive options desktop",
};
// This machine has no microphone: give the music test Chromium's fake ones to choose from.
const fs = require("node:fs");
fs.writeFileSync("music-test.js", fs.readFileSync("music-test.js", "utf8").replace('"--no-sandbox",', '"--no-sandbox", "--use-fake-device-for-media-stream",'));
const bad = [];
for (const name of groups[process.argv[2]].split(" ")) {
  for (let n = 1; n <= 2; n++) {
    const start = Date.now();
    const r = spawnSync("node", [name + "-test.js"], { encoding: "utf8", timeout: name === "listen" ? 780000 : 240000 });
    const ok = r.status === 0;
    console.log((ok ? "PASS " : "FAIL ") + name + " try " + n + " " + ((Date.now() - start) / 1000).toFixed(0) + "s" + (r.error ? " " + r.error.code : ""));
    if (!ok) console.log((r.stdout + r.stderr).slice(-2500));
    spawnSync("taskkill", ["/F", "/T", "/IM", "-Sugar-.exe"]);
    spawnSync("taskkill", ["/F", "/T", "/IM", "rally-core.exe"]);
    if (ok) break;
    if (n === 2) bad.push(name);
  }
}
console.log("FAILED: " + (bad.join(" ") || "none"));
process.exit(bad.length ? 1 : 0);

// Temporary: runs a group of tests against the installed Windows app and keeps going after failures.
const { spawnSync } = require("node:child_process");
const groups = {
  logic: "admin backup party robustness privacy core server transfer social-history record hardware codec consent cleanup effects devices cutoff golive-logic matrix platform updater invite diagnostics emoji find posts presence rollback final handover store support data klipy lang internet",
  ui1: "rules-ui support-ui handover-ui channel-menu admin-ui recovery rooms social inbox appearance controller protocol voice private-ui",
  ui2: "party-ui music clips clips-ui previews performance golive",
  ui3: "emoji-ui find-ui posts-ui social-all-ui final-ui media-route desktop",
  ui4: "theme layout popout ui-together idle upgrade",
  ui5: "hide-ip gif-search-ui lang-ui data-ui servers-ui",
  slow: "listen lifecycle",
};
// This machine has no microphone: give the music test Chromium's fake ones to choose from.
const fs = require("node:fs");
fs.writeFileSync("music-test.js", fs.readFileSync("music-test.js", "utf8").replace('"--no-sandbox",', '"--no-sandbox", "--use-fake-device-for-media-stream",'));
const bad = [];
for (const name of groups[process.argv[2]].split(" ")) {
  for (let n = 1; n <= 2; n++) {
    const start = Date.now();
    const r = spawnSync("node", [name + "-test.js"], { encoding: "utf8", timeout: process.argv[2] === "slow" ? 600000 : 240000 });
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

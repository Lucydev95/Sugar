"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const { installerFormat, choose } = require(
  process.env.SUGAR_PLATFORM_MODULE || "./app/platform",
);
const asset = (name) => ({
  name,
  digest: "sha256:" + "1".repeat(64),
  size: 100,
});
const rpm = (n) => "sugar-chat-0.8.1-" + n + ".x86_64.rpm";
const deb = "Sugar-0.8.1-amd64.deb";
const release = {
  tag_name: "v0.8.1",
  assets: [deb, rpm(1), rpm(10), rpm(2), rpm("11-debug")].map(asset),
};
for (const [marker, releaseText, legacy, expected] of [
  ["rpm", "ID=debian", "", "RPM"],
  ["deb", "ID=fedora", "", "DEB"],
  ["", "ID=nobara", "", "RPM"],
  ["", 'ID="nobara"\nID_LIKE="fedora"', "", "RPM"],
  ["", "ID=fedora", "", "RPM"],
  ["", "ID=ubuntu", "", "DEB"],
  ["", "ID=debian", "", "DEB"],
  ["", "ID=custom\nID_LIKE='rhel fedora'", "", "RPM"],
  ["", "ID=custom\nID_LIKE=debian", "", "DEB"],
  ["", "", "/etc/nobara-release", "RPM"],
  ["", "", "/etc/fedora-release", "RPM"],
  ["", "", "/etc/debian_version", "DEB"],
  ["", "ID=unknown", "", ""],
]) {
  const files = {
    readFileSync(file) {
      if (path.basename(file) === "package-format" && marker)
        return marker + "\n";
      if (file === "/usr/lib/os-release") return releaseText;
      throw Error("missing");
    },
    existsSync: (file) => file === legacy,
  };
  const format = installerFormat("linux", files);
  assert.equal(format, expected);
  if (format)
    assert.equal(
      choose(release, "0.8.0", "linux", format === "RPM").name,
      expected === "RPM" ? rpm(10) : deb,
    );
}
assert.equal(installerFormat("win32"), "EXE");
assert.throws(() => choose(release, "0.8.0", "linux"));
assert.throws(() =>
  choose({ ...release, assets: [asset(deb)] }, "0.8.0", "linux", true),
);
assert.throws(() =>
  choose({ ...release, assets: [asset(rpm(1))] }, "0.8.0", "linux", false),
);
assert.equal(choose(release, "0.8.1", "linux", true), null);
if (process.env.SUGAR_PLATFORM_MODULE) assert.equal(installerFormat(), "RPM");
console.log(
  "Linux package markers, OS fallback, numeric revisions, unknown and missing formats passed",
);

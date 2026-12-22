#!/bin/bash
# Real .deb updates of an installed Sugar as a normal user: a good one, a
# broken one that is undone with the kept package, and one that is undone with
# a package from the release page. Replaces /opt/sugar-chat and pkexec, so run
# it only in a throwaway system: SUGAR_TEST_DISPOSABLE=1 as root, with Xvfb,
# gcc and the Electron files in ./linux. GitHub is a local stand-in.
set -eu
[ "${SUGAR_TEST_DISPOSABLE:-}" = 1 ] && [ "$(id -u)" = 0 ] || { echo "Needs a throwaway system and root"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd); t=$(mktemp -d /tmp/sugar-e2e.XXXXXX); chmod 755 "$t"
electron=${ELECTRON:-$here/linux}; core=${CORE:-$here/core/target/release/rally-core}
for v in 1.0.0 1.0.1 1.0.2 1.0.3; do
  d=$t/pkg; rm -rf "$d"; mkdir -p "$d/DEBIAN" "$d/opt/sugar-chat/resources/app"
  cp -r "$electron"/. "$d/opt/sugar-chat/"; cp -r "$here"/app/. "$d/opt/sugar-chat/resources/app/"
  cp "$core" "$d/opt/sugar-chat/resources/app/"; echo deb > "$d/opt/sugar-chat/resources/app/package-format"
  sed -i "s/\"version\":\"[^\"]*\"/\"version\":\"$v\"/" "$d/opt/sugar-chat/resources/app/package.json"
  case $v in 1.0.2) echo '}{' >> "$d/opt/sugar-chat/resources/app/social.js";; 1.0.3) rm "$d/opt/sugar-chat/resources/app/rally-core";; esac
  printf 'Package: sugar-chat\nVersion: %s\nArchitecture: amd64\nMaintainer: test <test@example.invalid>\nDescription: test\n' $v > "$d/DEBIAN/control"
  chmod -R a+rX "$d"; chmod 4755 "$d/opt/sugar-chat/chrome-sandbox"
  dpkg-deb -Zgzip -z1 --root-owner-group --build "$d" "$t/Sugar-$v-amd64.deb" >/dev/null
done
rm -rf "$t/pkg"; chmod a+r "$t"/*.deb
# Approves everything, like a person at the prompt.
cat > "$t/pkexec.c" <<'C'
#include <stdio.h>
#include <unistd.h>
int main(int c, char **v) {
  FILE *f; if (setgid(0) || setuid(0)) return 127;
  f = fopen("/var/log/fake-pkexec", "a"); for (int i = 2; i < c; i++) fprintf(f, "%s ", v[i]);
  fprintf(f, "\n"); fclose(f); execv(v[2], v + 2); return 127;
}
C
gcc -o /usr/bin/pkexec "$t/pkexec.c"; chmod 4755 /usr/bin/pkexec; : > /var/log/fake-pkexec
cat > "$t/github.js" <<J
if (process.type === "browser") {
  const fs = require("fs"), crypto = require("crypto"), dir = "$t/";
  const release = (v) => { const name = "Sugar-" + v + "-amd64.deb", body = fs.readFileSync(dir + name);
    return Response.json({ tag_name: "v" + v, assets: [{ name, size: body.length, digest: "sha256:" + crypto.createHash("sha256").update(body).digest("hex") }] }); };
  global.fetch = async (url) => { url = String(url); fs.appendFileSync("/tmp/sugar-e2e-urls", url + "\n");
    if (url.endsWith("/releases/latest")) return release(fs.readFileSync(dir + "latest", "utf8").trim());
    const tag = /releases\/tags\/v([\d.]+)$/.exec(url); if (tag) return release(tag[1]);
    return new Response(fs.readFileSync(dir + url.split("/").pop())); };
}
J
id sugartest >/dev/null 2>&1 || useradd -m sugartest
rm -rf /home/sugartest/.config /tmp/sugar-e2e-urls
Xvfb :77 -screen 0 1400x900x24 >/dev/null 2>&1 & x=$!
state="/home/sugartest/.config/-Sugar-/update-state.json"
has() { grep -q "\"version\":\"$1\"" /opt/sugar-chat/resources/app/package.json; }
main() { for p in $(pgrep -u sugartest electron); do c=$(tr '\0' ' ' 2>/dev/null < "/proc/$p/cmdline") || continue; case $c in ''|*--type=*|*--self-test*) ;; *) echo "$p";; esac; done 2>/dev/null; }
until_() { for i in $(seq 240); do eval "$1" && return 0; sleep .5; done; echo "Timed out: $1"; cat "$state" "$t/app.log" /var/log/fake-pkexec; exit 1; }
start() { runuser -u sugartest -- env -i HOME=/home/sugartest DISPLAY=:77 PATH=/usr/bin:/bin NODE_OPTIONS="--require $t/github.js" /opt/sugar-chat/electron >"$t/app.log" 2>&1 & }
stop() { kill $(main) || true; until_ '[ -z "$(main)" ]'; }
trap 'kill $(main) $x 2>/dev/null || true; rm -rf "$t"' EXIT

apt-get install -y "$t/Sugar-1.0.0-amd64.deb" >/dev/null 2>&1; has 1.0.0
echo 1.0.1 > "$t/latest"; start
until_ 'has 1.0.1'; until_ 'grep -q "\"current\":{\"v\":\"1.0.1\"" "$state"'
[ "$(main | wc -l)" = 1 ]; [ "$(tail -1 /var/log/fake-pkexec | cut -d' ' -f1-3)" = "/usr/bin/apt-get install -y" ]
echo "ok - 1.0.1 passed its test, restarted Sugar and was confirmed"
stop

echo 1.0.2 > "$t/latest"; start; sleep 2; before=$(main)
until_ 'grep -q allow-downgrades /var/log/fake-pkexec'; until_ 'grep -q "\"bad\":\[\"1.0.2\"\]" "$state" && has 1.0.1'
sleep 3; [ "$(main)" = "$before" ]; ! grep -q 'tags/v1.0.1' /tmp/sugar-e2e-urls
dpkg -s sugar-chat | grep -q '^Version: 1.0.1'
echo "ok - 1.0.2 failed its test and 1.0.1 came back from the kept package while Sugar stayed open"
n=$(wc -l < /var/log/fake-pkexec); stop; start; sleep 8
[ "$(wc -l < /var/log/fake-pkexec)" = "$n" ]
echo "ok - 1.0.2 is not offered again"
stop

echo 1.0.3 > "$t/latest"; rm "$(dirname "$state")"/updates/*1.0.1*; start
until_ 'grep -q "\"1.0.3\"\]" "$state" && has 1.0.1'
grep -q 'tags/v1.0.1' /tmp/sugar-e2e-urls
echo "ok - 1.0.3 was undone with the 1.0.1 package from the release page"
stop
[ -z "$(ls /tmp | grep 'sugar-check\|sugar-self')" ]
apt-get purge -y sugar-chat >/dev/null 2>&1; kill $x
echo "Real package updates and rollbacks passed"

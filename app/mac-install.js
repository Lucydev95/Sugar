"use strict";
// Updates on a Mac. After Sugar has quit, a small script tests the new version
// from its verified disk image and puts it in the place of the old one.
const fs = require("node:fs"),
  path = require("node:path");

// The SugarChat.app this program runs from, or "" during development.
function bundle(executable = process.execPath) {
  const app = path.resolve(executable, "../../..");
  return app.endsWith(".app") ? app : "";
}
// macOS runs a freshly downloaded app from a hidden read-only place until it
// is moved. There, on a disk image, or in a folder of someone else, only the
// person can replace it.
function replaceable(app = bundle(), files = fs) {
  if (!app || /^\/Volumes\/|\/AppTranslocation\//.test(app)) return false;
  try {
    files.accessSync(app, fs.constants.W_OK);
    files.accessSync(path.dirname(app), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

const script = `
pid=$1 image=$2 app=$3 version=$4 report=$5 reopen=$6
name=Contents/MacOS/SugarChat work= tester=
clean() {
  [ -n "$work" ] || return 0
  hdiutil detach "$work/disk" -force >/dev/null 2>&1
  rm -rf "$work"
}
finish() {
  clean
  [ -z "$reopen" ] || open "$app"
  exit "$1"
}
fail() {
  printf '%s %s' "$version" "$1" >"$report"
  finish 1
}
open_again() {
  case "$(ps -axo command=)" in *"$app/$name"*) return 0 ;; esac
  return 1
}
rm -f "$report"
n=0
while kill -0 "$pid" 2>/dev/null; do
  n=$((n + 1))
  [ $n -lt 300 ] || fail busy
  sleep 0.2
done
folder=$(dirname "$app")
find "$folder" -maxdepth 1 -name '.sugar-update.*' -mmin +60 -exec rm -rf {} + 2>/dev/null
work=$(mktemp -d "$folder/.sugar-update.XXXXXX") || fail files
mkdir "$work/disk"
hdiutil attach "$image" -nobrowse -readonly -noautoopen -mountpoint "$work/disk" >/dev/null || fail image
new=$work/SugarChat.app
ditto "$work/disk/SugarChat.app" "$new" || fail files
[ "$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$new/Contents/Info.plist")" = "$version" ] || fail image
codesign --verify --deep --strict "$new" || fail image
"$new/$name" --self-test >/dev/null 2>&1 &
tester=$!
(sleep 90; kill -9 $tester) >/dev/null 2>&1 &
limit=$!
wait $tester
result=$?
kill $limit 2>/dev/null
[ $result = 0 ] || fail self-test
! open_again || fail busy
mv "$app" "$work/old.app" || fail files
if ! mv "$new" "$app"; then
  mv "$work/old.app" "$app"
  fail files
fi
touch "$app"
finish 0
`;
function command(image, item, pid, report, reopen, app = bundle()) {
  return [
    "/bin/sh",
    [
      "-c",
      script,
      "sugar-update",
      String(pid),
      image,
      app,
      item.v,
      report,
      reopen ? "1" : "",
    ],
  ];
}
module.exports = { bundle, replaceable, command };

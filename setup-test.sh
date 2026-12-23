#!/bin/bash
# Runs the real setup.nsi under Wine with a small stand-in for the app: a
# working upgrade, a version that fails its test, an interrupted exchange, a
# custom folder and removal. Needs makensis and a 64-bit Wine.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
export WINEPREFIX=${WINEPREFIX:-$(mktemp -d /tmp/sugar-wine.XXXXXX)} WINEDEBUG=-all WINEDLLOVERRIDES="mscoree,mshtml="
wine=${WINE:-wine}
w=$(mktemp -d /tmp/sugar-setup.XXXXXX); cd "$w"
say() { echo "ok - $*"; }
fail() { echo "not ok - $*"; find "$dir" -type f | head -40; exit 1; }
# build <version> <exit code of the self-test> [extra file]
build() {
  mkdir -p "$1/stage/windows/resources/app/gifs" output
  cp "$here"/{setup.nsi,swap.nsh,setup-lang.nsh,list-files.py,wizard.bmp,sugar.ico} "$1/stage/"
  sed -i "1i Target amd64-unicode" "$1/stage/setup.nsi"
  sed -i "s/VERSION \".*\"/VERSION \"$1\"/" "$1/stage/setup.nsi"
  [ -z "${4:-}" ] || sed -i "s|^  !insertmacro SugarFiles SwapFile|&\n  $4|" "$1/stage/setup.nsi"
  cat > app.nsi <<N
Target amd64-unicode
Unicode true
SilentInstall silent
RequestExecutionLevel user
OutFile "$1/stage/windows/-Sugar-.exe"
!include FileFunc.nsh
Section
\${GetParameters} \$0
StrCmp \$0 "--hold" 0 +3
Sleep 30000
Return
StrCmp \$0 "--self-test" 0 open
SetErrorLevel $2
Return
open:
FileOpen \$1 "\$EXEDIR\\opened.txt" w
FileWrite \$1 "$1 \$0"
FileClose \$1
SectionEnd
N
  makensis -V1 app.nsi
  (cd "$1/stage/windows"
  echo "$1" | tee version resources/app/package.json resources/app/gifs/one.gif >/dev/null
  echo "$1" > 'money $5.txt'
  [ -z "${3:-}" ] || { mkdir -p extra/deep; echo "$1" > "extra/deep/$3"; })
  (cd "$1/stage"; python3 list-files.py; makensis -V2 -WX setup.nsi)
}
setup() { v=$1; shift; "$wine" "output/Sugar-$v-Setup-x64.exe" /S "$@" || return $?; }
all() { for f in version resources/app/package.json resources/app/gifs/one.gif 'money $5.txt'; do [ "$(cat "$dir/$f")" = "$1" ] || fail "$f should be $1"; done; }
build 1.0.0 0
build 1.0.1 0 new.txt
build 1.0.2 1
# Stops in the middle of the exchange, like a power cut.
build 1.0.3 0 cut.txt "System::Call 'kernel32::TerminateProcess(p -1, i 9)'"
"$wine" wineboot -i >/dev/null 2>&1 || true
user=$(ls "$WINEPREFIX/drive_c/users" | grep -v Public | head -1)
dir="$WINEPREFIX/drive_c/users/$user/AppData/Local/Programs/-Sugar-"
key='HKCU\Software\Microsoft\Windows\CurrentVersion'

setup 1.0.0; all 1.0.0
[ ! -e "$dir/sugar-update" ] && [ -e "$dir/Uninstall.exe" ] || fail "leftovers"
say "new installation"

echo mine > "$dir/notes.txt"; echo mine > "$dir/resources/mine.txt"
setup 1.0.1; all 1.0.1
[ -e "$dir/extra/deep/new.txt" ] && [ ! -e "$dir/sugar-update" ] || fail "upgrade"
[ "$(cat "$dir/notes.txt" "$dir/resources/mine.txt" | uniq)" = mine ] || fail "foreign files"
say "upgrade keeps files it does not know"

if setup 1.0.2; then fail "a broken version was accepted"; fi
all 1.0.1
[ "$(cat "$dir/sugar-update/failed.txt")" = "1.0.2 self-test" ] || fail "report"
say "a version that fails its test changes nothing"

if setup 1.0.3; then fail "should have stopped"; fi
all 1.0.3; [ -e "$dir/sugar-update/journal" ] || fail "journal"
"$wine" reg query "$key\\RunOnce" | grep -q 'repair.exe' || fail "repair at sign-in"
"$wine" "$dir/sugar-update/repair.exe" /S /REPAIR /REOPEN || true
for i in $(seq 60); do [ -e "$dir/opened.txt" ] && break; sleep .5; done
all 1.0.1
[ "$(cat "$dir/opened.txt")" = "1.0.1 --after-repair" ] || fail "reopened"
[ ! -e "$dir/extra/deep/cut.txt" ] || fail "new files left"
[ ! -e "$dir/sugar-update/journal" ] || fail "journal left"
if "$wine" reg query "$key\\RunOnce" /v SugarRepair >/dev/null 2>&1; then fail "entry left"; fi
say "an interrupted exchange is undone by the repair tool"

if setup 1.0.3; then fail "should have stopped"; fi
# Half of the files moved: put the exchange in the middle by hand.
rm -f "$dir/opened.txt"
mv "$dir/version" "$dir/sugar-update/new/version"
mv "$dir/resources/app/package.json" "$dir/sugar-update/new/resources/app/package.json"
mv "$dir/sugar-update/old/resources/app/package.json" "$dir/resources/app/package.json"
setup 1.0.1 /REOPEN; all 1.0.1
for i in $(seq 60); do [ -e "$dir/opened.txt" ] && break; sleep .5; done
[ -e "$dir/opened.txt" ] || fail "not reopened"
rm "$dir/opened.txt"
say "setup repairs a half finished exchange and reopens Sugar"

"$wine" "$dir/-Sugar-.exe" --hold & held=$!
sleep 3
if setup 1.0.0; then fail "replaced a program in use"; fi
all 1.0.1
[ "$(cat "$dir/sugar-update/failed.txt")" = "1.0.0 busy" ] || fail "busy report"
wait $held || true
say "a program that is still open keeps its version"

setup 1.0.0; all 1.0.0
say "going back to an older version"

data="$WINEPREFIX/drive_c/users/$user/AppData/Roaming/-Sugar-"
mkdir -p "$data/rooms"; echo chat > "$data/rooms/a.jsonl"
"$wine" "$dir/Uninstall.exe" /S
for i in $(seq 60); do [ -e "$dir/Uninstall.exe" ] || break; sleep .5; done
sleep 1
[ "$(cd "$dir"; find . -type f | sort | tr '\n' ' ')" = "./extra/deep/new.txt ./notes.txt ./resources/mine.txt " ] || fail "removal"
[ "$(cat "$data/rooms/a.jsonl")" = chat ] || fail "silent removal deleted the chats"
say "removal leaves only files it does not know, and the chats"

# Answers the questions of the uninstaller by keyboard: y, n or Escape.
if command -v xdotool >/dev/null && [ -n "${DISPLAY:-}" ]; then
  gone() { for i in $(seq 40); do [ -e "$dir/Uninstall.exe" ] || return 0; sleep .5; done; return 1; }
  remove() {
    "$wine" "$dir/Uninstall.exe" & sleep 4
    xdotool key Return; sleep 2
    for k in "$@"; do xdotool key "$k"; sleep 1.5; done
  }
  close() { "$wineserver" -k || true; sleep 2; }
  wineserver=${WINESERVER:-$(command -v wineserver || ls /usr/lib/wine/wineserver* | head -1)}
  setup 1.0.0; remove y; gone || fail "keep: not removed"; close
  [ -e "$data/rooms/a.jsonl" ] || fail "keep: chats deleted"
  setup 1.0.0; remove Escape; close
  [ -e "$dir/-Sugar-.exe" ] && [ -e "$data/rooms/a.jsonl" ] || fail "cancel"
  setup 1.0.0; remove n Return; close
  [ -e "$dir/-Sugar-.exe" ] && [ -e "$data/rooms/a.jsonl" ] || fail "second question: Enter must delete nothing"
  setup 1.0.0; remove n y; gone || fail "delete: not removed"; sleep 2; close
  [ ! -e "$data" ] || fail "delete: chats left"
  say "removal asks, keeps by default and deletes only after two answers"
fi

dir="$WINEPREFIX/drive_c/My Apps/Sugar"
# Setup wants this option without quotes, which Wine would add.
echo 'output\Sugar-1.0.0-Setup-x64.exe /S /D=C:\My Apps\Sugar' > go.cmd
"$wine" cmd /c go.cmd; all 1.0.0
setup 1.0.1; all 1.0.1
say "updates stay in a custom folder"
"$wine" "$dir/Uninstall.exe" /S; sleep 3
[ ! -e "$dir/-Sugar-.exe" ] || fail "custom removal"
rm -rf "$w"
echo "Setup upgrades, tests, repairs and custom folders passed"

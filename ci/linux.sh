#!/bin/bash
# Temporary: linux.sh <package>. Removal through the app menu entry, keeping and then deleting the chats.
set -eu
pkg=$(realpath "$1"); case $pkg in *.rpm) put="dnf -y install";; *) put="apt-get install -y";; esac
sudo sh -c 'mkdir -p /etc/polkit-1/rules.d; echo "polkit.addRule(function(a,s){if(a.id==\"org.freedesktop.policykit.exec\")return polkit.Result.YES;});" > /etc/polkit-1/rules.d/00-test.rules; chmod a+rx /etc/polkit-1/rules.d; chmod a+r /etc/polkit-1/rules.d/00-test.rules'; sleep 3
grep -A3 uninstall /usr/share/applications/sugar-chat.desktop
data=$HOME/.config/-Sugar-
# Shell test under a virtual display; the answers are given by a preloaded script.
go(){ cat > /tmp/answer.js <<J
if (process.versions.electron && process.type === "browser") { const { app, dialog } = require("electron"); const a = [$1];
 dialog.showMessageBox = async (_, t) => { console.log("ASKED", t.message, t.buttons); return { response: a.shift() ?? 0 }; }; }
J
SHELL=/bin/bash NODE_OPTIONS="--require /tmp/answer.js" timeout 100 xvfb-run -a dbus-run-session /opt/sugar-chat/electron --uninstall >/tmp/go.log 2>&1 || true; grep ASKED /tmp/go.log || { tail -20 /tmp/go.log; exit 1; }; sleep 4; }
timeout 12 xvfb-run -a /opt/sugar-chat/electron >/dev/null 2>&1 || true; mkdir -p "$data/rooms"; echo chat > "$data/rooms/mine"
mkdir -p ~/.config/autostart; printf '[Desktop Entry]\nType=Application\nName=-Sugar-\nExec=/opt/sugar-chat/electron\n' > ~/.config/autostart/sugar-chat.desktop
go 0; [ -x /opt/sugar-chat/electron ]; echo "OK cancel"
go 1; [ ! -e /opt/sugar-chat/electron ] && [ -e "$data/rooms/mine" ] && [ ! -e ~/.config/autostart/sugar-chat.desktop ]; echo "OK removed, chats kept"
sudo $put "$pkg" >/dev/null 2>&1; [ -x /opt/sugar-chat/electron ]
go 2,1; [ ! -e /opt/sugar-chat/electron ] && [ ! -e "$data" ]; echo "OK removed with everything"
echo LINUX PASSED

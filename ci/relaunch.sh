#!/bin/bash
# Temporary: automatic update with approval, without Playwright, so the relaunched app is left alone.
set -eu
f=$(realpath "$1"); export HOME; unset EXE || true
echo 'polkit.addRule(function(a,s){if(a.id=="org.freedesktop.policykit.exec")return polkit.Result.YES;});' | sudo tee /etc/polkit-1/rules.d/00-test.rules >/dev/null
sudo chmod a+rx /etc/polkit-1/rules.d; sudo chmod a+r /etc/polkit-1/rules.d/00-test.rules; sleep 3
cat > /tmp/fake.js <<J
if (process.versions.electron && process.type === "browser") global.fetch = async (u) => u.endsWith("/releases/latest")
 ? Response.json({tag_name:"v0.9.2",assets:[{name:"$(basename $f)",size:$(stat -c %s $f),digest:"sha256:$(sha256sum $f | cut -d' ' -f1)"}]})
 : new Response(require("fs").readFileSync("$f"));
J
grep -q 0.9.1 /opt/sugar-chat/resources/app/package.json
if [ -n "${TRACE:-}" ]; then
sudo -E env NODE_OPTIONS="--require /tmp/fake.js" SHELL=/bin/bash HOME="$HOME" strace -f -tt -u "$(id -un)" -e trace=execve,exit_group,kill -o /tmp/trace /opt/sugar-chat/electron >/tmp/app.log 2>&1 &
else
NODE_OPTIONS="--require /tmp/fake.js" SHELL=/bin/bash /opt/sugar-chat/electron >/tmp/app.log 2>&1 &
fi
old=$!
for i in $(seq 1 90); do sleep 1; kill -0 $old 2>/dev/null || break; done
sleep 8
echo "== all sugar processes"; ps -eo pid,ppid,etimes,stat,args | grep '[s]ugar-chat' | cut -c1-220 || true
[ -z "${TRACE:-}" ] || { echo "== trace"; sudo grep -v 'ENOENT' /tmp/trace | grep -n 'execve\|killed\|exit_group' | cut -c1-330 | tail -45; }
echo "== readlink"; ls -la /opt/sugar-chat/electron /home/*/.config/-Sugar-/Singleton* 2>&1 | head
grep -q 0.9.2 /opt/sugar-chat/resources/app/package.json || { echo "Not updated"; tail -20 /tmp/app.log; exit 1; }
ps -eo pid,etimes,args | grep '[s]ugar-chat/electron' | grep -v type= || { echo "Not relaunched"; tail -20 /tmp/app.log; echo "== manual start"; (timeout 6 /opt/sugar-chat/electron; echo "exit $?") 2>&1 | tail -4; exit 1; }
kill -0 $old 2>/dev/null && { echo "Old process still there"; exit 1; }
xwininfo -root -tree | grep -- '-Sugar-'
echo "Approved install replaced 0.9.1 with 0.9.2 and relaunched Sugar with a window"
for p in $(pgrep -x electron); do tr '\0' ' ' </proc/$p/cmdline | grep -q type= || { grep NoNewPrivs /proc/$p/status; grep -q 'NoNewPrivs:.0' /proc/$p/status || exit 1; }; done
pkill -f /opt/sugar-chat/electron || true

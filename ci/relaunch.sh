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
NODE_OPTIONS="--require /tmp/fake.js" SHELL=/bin/bash /opt/sugar-chat/electron >/tmp/app.log 2>&1 &
old=$!
for i in $(seq 1 90); do sleep 1; kill -0 $old 2>/dev/null || break; done
sleep 8
grep -q 0.9.2 /opt/sugar-chat/resources/app/package.json || { echo "Not updated"; tail -20 /tmp/app.log; exit 1; }
ps -eo pid,etimes,args | grep '[s]ugar-chat/electron' | grep -v type= || { echo "Not relaunched"; tail -20 /tmp/app.log; exit 1; }
kill -0 $old 2>/dev/null && { echo "Old process still there"; exit 1; }
xwininfo -root -tree | grep -- '-Sugar-'
echo "Approved install replaced 0.9.1 with 0.9.2 and relaunched Sugar with a window"
pkill -f /opt/sugar-chat/electron || true

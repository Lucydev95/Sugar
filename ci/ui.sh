#!/bin/bash
# Usage: ui.sh FORMAT PKG
set -u; bad=0
run(){ xvfb-run -a -s '-screen 0 1920x1080x24' bash -c "openbox --sm-disable >/dev/null 2>&1 & sleep 1; $1" && echo "PASS $1" || { echo "FAIL $1"; bad=1; }; }
export PKG=$2 FORMAT=$1
run "node ci/real-update.js"
export EXE=/opt/sugar-chat/electron INTERNET=1 MOTION=1
SUGAR_TEST_X11=1 run "node desktop-test.js"
for t in rpm-ui inbox voice rooms private-ui social media-route; do run "node $t-test.js"; done
exit $bad

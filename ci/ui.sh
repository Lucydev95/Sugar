#!/bin/bash
# Usage: ui.sh FORMAT PKG
set -u; bad=0
run(){ xvfb-run -a -s '-screen 0 1920x1080x24' bash -c "openbox --sm-disable >/dev/null 2>&1 & sleep 1; $1" && echo "PASS $1" || { echo "FAIL $1"; bad=1; }; }
export PKG=$2 FORMAT=$1
echo "Missing libraries:"; ldd /opt/sugar-chat/electron | grep 'not found'
(xvfb-run -a timeout 8 /opt/sugar-chat/electron --user-data-dir=/tmp/diag; echo "direct start exit $? (124 = kept running)") 2>&1 | grep -v 'SharedImage\|raster' | tail -15
run "node ci/real-update.js"
run "bash ci/relaunch.sh $2"
[ "${UI:-1}" = 1 ] || exit $bad
export EXE=/opt/sugar-chat/electron INTERNET=1 MOTION=1
SUGAR_TEST_X11=1 run "node desktop-test.js"
for t in servers-ui hide-ip gif-search-ui lang-ui data-ui rules-ui support-ui window-buttons channel-menu handover-ui rpm-ui inbox voice rooms private-ui social media-route admin-ui recovery party-ui appearance controller theme layout popout ui-together emoji-ui find-ui posts-ui social-all-ui final-ui idle lifecycle; do run "node $t-test.js"; done
exit $bad

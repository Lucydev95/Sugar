#!/bin/bash
# Runs one group of tests on a Mac: test.sh <group> <chip>. EXE is the program.
set -u
mkdir -p shots
failed=
one() {
  for try in 1 2; do
    # A Mac has no "timeout" command.
    if perl -e 'alarm shift; exec @ARGV' 300 "$@" >out.log 2>&1; then
      echo "PASS $*"
      return
    fi
    echo "FAIL $* (try $try)"
    tail -25 out.log
    pkill -f SugarChat.app || true
  done
  failed="$failed $2"
}
case $1 in
  mac)
    bash mac/fetch.sh "$2"
    export PLAYER="$PWD/mac-electron-$2/Electron.app/Contents/MacOS/Electron"
    # GitHub's Mac has nobody to press "Allow" for the sound of other apps.
    if [ -n "${GITHUB_ACTIONS:-}" ]; then
      for db in "$HOME" ""; do
        sudo sqlite3 "$db/Library/Application Support/com.apple.TCC/TCC.db" "insert or replace into access (service,client,client_type,auth_value,auth_reason,auth_version,indirect_object_identifier,flags) values ('kTCCServiceAudioCapture','/opt/hca/hosted-compute-agent',1,2,0,1,'UNUSED',0)"
      done
    fi
    # Without Apple's signature macOS says no, but it must not say "damaged".
    spctl --assess --type execute -vv /Applications/SugarChat.app
    system_profiler SPAudioDataType
    perl -e 'alarm shift; exec @ARGV' 400 env SHOT=shots/mac.png node mac-test.js || failed="$failed mac-test.js"
    node mac-update-test.js images || failed="$failed mac-update-test.js"
    ;;
  logic) names="admin backup party robustness privacy core server transfer social-history hardware codec consent cleanup effects cutoff golive-logic matrix platform invite internet diagnostics emoji find posts presence rollback final handover support data klipy lang servers" ;;
  screens1) names="rules-ui support-ui handover-ui channel-menu admin-ui recovery rooms social inbox appearance voice private-ui lang-ui data-ui servers-ui hide-ip" ;;
  screens2) names="party-ui music emoji-ui find-ui posts-ui social-all-ui final-ui media-route desktop theme ui-together idle controller golive" ;;
esac
[ "$1" != logic ] || one node link-test.js app/sugar-link
for name in ${names:-}; do one node "$name-test.js"; done
echo "FAILED:${failed:- none}"
[ -z "$failed" ]

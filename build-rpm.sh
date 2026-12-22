#!/bin/bash
set -eu
mkdir -p ../output
stage="$(mktemp -d "$PWD/rpm.XXXXXX")"
dpkg-deb -x ../output/Sugar-1.1.0-amd64.deb "$stage/files"
# Allow a revised RPM to reuse the released Electron and native payload. The
# scripts depend on each other, so take all of them.
install -m 644 app/*.{js,html,css} app/package.json "$stage/files/opt/sugar-chat/resources/app/"
rpmbuild -bb --define "_topdir $stage/build" --define "sugardir $stage/files" sugar.spec
cp "$stage/build/RPMS/x86_64/sugar-chat-1.1.0-1.x86_64.rpm" ../output/
rpmkeys --checksig ../output/sugar-chat-1.1.0-1.x86_64.rpm

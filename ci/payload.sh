#!/bin/bash
# Temporary: unpacks the tested Windows installer for the Store package.
set -eux
gh run download "$RUN" -R "$GITHUB_REPOSITORY" -n out -D installer
setup=$(find installer -name "Sugar-$VERSION-Setup-x64.exe" | head -1); test -n "$setup"; echo "$SHA  $setup" | sha256sum -c -
npm install --ignore-scripts --no-audit --no-save playwright@1.66.1 && npx playwright install --with-deps chromium-headless-shell >/dev/null
node store/logos.js out/logos
7z x -y -oout/unpacked "$setup" >/dev/null
mv out/unpacked/sugar-update/new out/win && rm -rf out/unpacked out/win/Uninstall.exe; ls out/win out/win/resources/app | head -80
# The installer must hold exactly this source.
test "$(node -p 'require("./out/win/resources/app/package.json").version')" = "$VERSION"
for f in $(cd app && find . -name '*.js' -o -name '*.html' -o -name '*.css'); do cmp "app/$f" "out/win/resources/app/$f"; done

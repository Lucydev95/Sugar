#!/bin/bash
# Temporary: this branch's app on the 1.0.0 Windows build, as 1.0.0 and as a stand-in for the next version.
set -eux
gh release download v1.0.0 -R "$GITHUB_REPOSITORY" -p 'Sugar-1.0.0-Setup-x64.exe' -p SHA256SUMS.txt
grep Setup SHA256SUMS.txt | sha256sum -c -
rustup target add x86_64-pc-windows-gnu
cargo build --manifest-path core/Cargo.toml --release --locked --target x86_64-pc-windows-gnu &
npm install --ignore-scripts --no-audit --no-save playwright@1.66.1 && npx playwright install --with-deps chromium-headless-shell >/dev/null
node store/logos.js out/logos
7z x -y -oout/win Sugar-1.0.0-Setup-x64.exe >/dev/null
mv out/win/sugar-update/new out/new && rm -rf out/win && mv out/new out/win && rm -f out/win/Uninstall.exe; ls out/win out/win/resources/app | head -80
wait %1
cp -r app/. out/win/resources/app/
cp core/target/x86_64-pc-windows-gnu/release/rally-core.exe out/win/resources/app/

npm ci --prefix branding --ignore-scripts
node branding/brand.js out/win/-Sugar-.exe "$(node -p 'require("./app/package.json").version')"

#!/bin/bash
# Temporary: package this branch with the released 1.2.0 native files, as 1.3.0 and as newer stand-ins.
# core/ and link/ changed since 1.2.0 and are built here. encoder/ and process-audio.cpp did not change.
set -eux
root=$PWD; V=1.3.0; mkdir -p out w store-in; base=https://github.com/Lucydev95/Sugar/releases/download/v1.2.0
for f in Sugar-1.2.0-amd64.deb Sugar-1.2.0-Setup-x64.exe Sugar-1.2.0-server-linux-x64.tar.gz; do curl -fsSL $base/$f -o w/$f; done
(cd w && sha256sum -c <<S
a36e25bd5386da35bbdff0f0f732fa8d33b5c88833cb3d4a73e9e4f56c39e005  Sugar-1.2.0-Setup-x64.exe
36b823dbed5dc587d843b7e4950c6dd62063be95c31cd00d04877a7896849e01  Sugar-1.2.0-amd64.deb
e445efe0837c6326e6129d5e866dbf5f388a3647fa90374f83f1aa222e3c9fe0  Sugar-1.2.0-server-linux-x64.tar.gz
S
)
# The Store's first version kept its data elsewhere, so its update is tested too.
curl -fsSL https://github.com/Lucydev95/Sugar/releases/download/v1.1.0/Sugar-1.1.0-Setup-x64.exe -o w/first.exe
echo "97f47fde781a3d0dc243aab7f428b1ff21d0a4a621fa8a5d37cda30355dbc9ed  w/first.exe" | sha256sum -c
rustup update stable --no-self-update >/dev/null; rustup target add x86_64-pc-windows-gnu; rustc --version
cargo build -q --manifest-path core/Cargo.toml --release --locked &
cargo build -q --manifest-path link/Cargo.toml --release --locked &
CARGO_TARGET_DIR=$root/core/target-win cargo build -q --manifest-path core/Cargo.toml --release --locked --target x86_64-pc-windows-gnu &
CARGO_TARGET_DIR=$root/core/target-headless cargo build -q --manifest-path core/Cargo.toml --release --locked --features headless &
for j in $(jobs -p); do wait $j; done
core=core/target/release/rally-core link=link/target/release/sugar-link small=core/target-headless/release/rally-core
for f in $core $link $small; do objdump -T $f | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1; done
npm install --ignore-scripts --no-audit --no-save playwright@1.66.1 && npx playwright install --with-deps chromium-headless-shell >/dev/null
node store/logos.js store-in/logos
npm ci --prefix branding --ignore-scripts --no-audit --no-fund
linux(){
  d=w/deb; dpkg-deb -R w/Sugar-1.2.0-amd64.deb $d
  cp -r app/. $d/opt/sugar-chat/resources/app/; cp sugar-chat.desktop $d/usr/share/applications/
  cp $core $link $d/opt/sugar-chat/resources/app/
  sed -i "s/^Version: .*/Version: $V/" $d/DEBIAN/control
  chmod -R a+rX $d; chmod 4755 $d/opt/sugar-chat/chrome-sandbox
  dpkg-deb -Zzstd -z3 --root-owner-group --build $d out/Sugar-$V-amd64.deb
  mv $d/DEBIAN w/DEBIAN
  rpmbuild -bb --define "_topdir $root/w/rpm" --define "sugardir $root/$d" sugar.spec
  cp w/rpm/RPMS/x86_64/*.rpm out/
  # The server for Linux without a desktop.
  mkdir w/srv; tar -xzf w/Sugar-1.2.0-server-linux-x64.tar.gz -C w/srv
  cp compose.yaml server.js Dockerfile HOSTING.md .dockerignore w/srv/
  for f in archive.js backups.js room.js internet.js lang.js LICENSE Rust-notices.txt Link-notices.txt; do cp app/$f w/srv/app/; done
  cp $small $link w/srv/app/
  chmod 755 w/srv/app/rally-core w/srv/app/sugar-link
  tar -czf out/Sugar-$V-server-linux-x64.tar.gz --owner=0 --group=0 -C w/srv .
}
7z x -y -ow/u w/Sugar-1.2.0-Setup-x64.exe >/dev/null; mv w/u/sugar-update/new w/old; rm -f w/old/Uninstall.exe; ls w/old
cp -r w/old w/win; cp -r app/. w/win/resources/app/
cp core/target-win/x86_64-pc-windows-gnu/release/rally-core.exe winlink/sugar-link.exe w/win/resources/app/
7z x -y -ow/f w/first.exe >/dev/null; mv w/f/sugar-update/new w/first; rm -f w/first/Uninstall.exe
# windows <version> <file name> [language id to force]
windows(){ v=$1; s=w/s-$2/stage
  mkdir -p $s; cp -r w/win $s/windows
  sed -i "s/\"$V\"/\"$v\"/" $s/windows/resources/app/package.json
  node branding/brand.js $s/windows/-Sugar-.exe $v
  cp setup.nsi swap.nsh setup-lang.nsh list-files.py wizard.bmp sugar.ico $s/
  sed -i "s/VERSION \"$V\"/VERSION \"$v\"/" $s/setup.nsi
  # 1.3.2 does not start. 1.3.3 stops like a power cut, with all files moved but the journal still there.
  [ $v != 1.3.2 ] || sed -i '1i throw Error("Broken on purpose");' $s/windows/resources/app/main.js
  [ $v != 1.3.3 ] || sed -i "s|^  !insertmacro SugarFiles SwapFile|&\n  System::Call 'kernel32::TerminateProcess(p -1, i 9)'|" $s/setup.nsi
  [ -z "${3:-}" ] || sed -i "s/^Function \(un\)\?\.onInit$/&\n  StrCpy \$LANGUAGE $3/" $s/setup.nsi
  sed -i "s|^OutFile .*|OutFile \"$root/out/$2.exe\"|" $s/setup.nsi
  (cd $s; python3 list-files.py; makensis -V2 -WX setup.nsi)
  [ $v = $V ] && [ -z "${3:-}" ] && mv $s/windows store-in/new; rm -rf w/s-$2
}
linux & pids=($!)
for p in "${pids[@]}"; do wait $p; done
pids=()
windows $V Sugar-$V-Setup-x64 & pids+=($!)
for v in 1.3.1 1.3.2 1.3.3; do windows $v Sugar-$v-Setup-x64 & pids+=($!); done
for p in "${pids[@]}"; do wait $p; done
pids=(); windows $V lang-hu 1038 & pids+=($!); windows $V lang-pl 1045 & pids+=($!); for p in "${pids[@]}"; do wait $p; done
mv w/old store-in/old; mv w/first store-in/first
[ $(ls out | wc -l) = 9 ]
ls -l out; sha256sum out/*

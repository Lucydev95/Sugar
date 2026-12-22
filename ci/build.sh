#!/bin/bash
# Temporary: package this branch with the released 0.9.1 native payload, as 1.1.0 and as newer stand-ins.
set -eux
root=$PWD; mkdir -p out w; base=https://github.com/Lucydev95/Sugar/releases/download/v0.9.1
curl -fsSL $base/Sugar-0.9.1-amd64.deb -o w/a.deb; curl -fsSL $base/Sugar-0.9.1-Setup-x64.exe -o w/a.exe
# encoder/ and process-audio.cpp are unchanged since 0.9.1. link/ changed in 1.1.0: the Windows one comes from its own job.
rustup target add x86_64-pc-windows-gnu
cargo build --manifest-path core/Cargo.toml --release --locked &
cargo build --manifest-path link/Cargo.toml --release --locked &
CARGO_TARGET_DIR=$root/core/target-win cargo build --manifest-path core/Cargo.toml --release --locked --target x86_64-pc-windows-gnu
wait
for f in core/target/release/rally-core link/target/release/sugar-link; do objdump -T $f | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1; done
linux(){ v=$1
  d=w/deb$v; dpkg-deb -R w/a.deb $d
  cp -r app/. $d/opt/sugar-chat/resources/app/
  cp core/target/release/rally-core link/target/release/sugar-link $d/opt/sugar-chat/resources/app/
  sed -i "s/\"1.1.0\"/\"$v\"/" $d/opt/sugar-chat/resources/app/package.json
  sed -i "s/^Version: .*/Version: $v/" $d/DEBIAN/control
  chmod -R a+rX $d; chmod 4755 $d/opt/sugar-chat/chrome-sandbox
  dpkg-deb -Zzstd -z3 --root-owner-group --build $d out/Sugar-$v-amd64.deb
  sed "s/^Version: .*/Version: $v/" sugar.spec > w/$v.spec
  mv $d/DEBIAN w/DEBIAN$v
  rpmbuild -bb --define "_topdir $root/w/rpm$v" --define "sugardir $root/$d" w/$v.spec
  cp w/rpm$v/RPMS/x86_64/*.rpm out/
}
7z x -y -ow/win w/a.exe >/dev/null
rm -rf w/win/\$PLUGINSDIR w/win/Uninstall.exe; ls w/win
cp -r app/. w/win/resources/app/
cp core/target-win/x86_64-pc-windows-gnu/release/rally-core.exe winlink/sugar-link.exe w/win/resources/app/
# Names the Windows program SugarChat (PR 18).
npm ci --prefix branding --ignore-scripts --no-audit --no-fund
windows(){ v=$1; s=w/s$v/stage
  mkdir -p $s w/output; cp -r w/win $s/windows
  sed -i "s/\"1.1.0\"/\"$v\"/" $s/windows/resources/app/package.json
  node branding/brand.js $s/windows/-Sugar-.exe $v
  cp setup.nsi swap.nsh list-files.py wizard.bmp sugar.ico $s/
  sed -i "s/VERSION \"1.1.0\"/VERSION \"$v\"/" $s/setup.nsi
  # 1.1.2 does not start. 1.1.3 stops like a power cut, with all files moved but the journal still there.
  [ $v != 1.1.2 ] || sed -i '1i throw Error("Broken on purpose");' $s/windows/resources/app/main.js
  [ $v != 1.1.3 ] || sed -i "s|^  !insertmacro SugarFiles SwapFile|&\n  System::Call 'kernel32::TerminateProcess(p -1, i 9)'|" $s/setup.nsi
  (cd $s; python3 list-files.py; mkdir -p ../../output ../output; makensis -V2 setup.nsi)
  find w -name "Sugar-$v-Setup-x64.exe" -exec cp {} out/ \;
}
pids=(); for v in 1.1.0; do linux $v & pids+=($!); done; for p in "${pids[@]}"; do wait $p; done
pids=(); for v in 1.1.0 1.1.1 1.1.2 1.1.3; do windows $v & pids+=($!); done; for p in "${pids[@]}"; do wait $p; done
[ $(ls out | wc -l) = 6 ]
# The server for Linux without a desktop: no graphics libraries.
CARGO_TARGET_DIR=$root/core/target-headless cargo build --manifest-path core/Cargo.toml --release --locked --features headless
mkdir -p w/srv/app
cp compose.yaml server.js Dockerfile HOSTING.md .dockerignore w/srv/
for f in archive.js backups.js room.js internet.js LICENSE Rust-notices.txt Link-notices.txt; do cp app/$f w/srv/app/; done
cp core/target-headless/release/rally-core w/deb1.1.0/opt/sugar-chat/resources/app/sugar-link w/srv/app/
chmod 755 w/srv/app/rally-core w/srv/app/sugar-link
objdump -T w/srv/app/rally-core | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1; ldd w/srv/app/rally-core
tar -czf out/Sugar-1.1.0-server-linux-x64.tar.gz --owner=0 --group=0 -C w/srv .
ls -l out; sha256sum out/*

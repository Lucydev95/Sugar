#!/bin/bash
# Temporary: package this branch with the released 0.9.1 native payload, as 0.9.1 and as a fake 0.9.2.
set -eux
root=$PWD; mkdir -p out w; base=https://github.com/Lucydev95/Sugar/releases/download/v0.9.1
curl -fsSL $base/Sugar-0.9.1-amd64.deb -o w/a.deb; curl -fsSL $base/Sugar-0.9.1-Setup-x64.exe -o w/a.exe
# link/, encoder/ and process-audio.cpp are unchanged since 0.9.1, so only the room server is rebuilt.
rustup target add x86_64-pc-windows-gnu
cargo build --manifest-path core/Cargo.toml --release --locked
cargo build --manifest-path core/Cargo.toml --release --locked --target x86_64-pc-windows-gnu
objdump -T core/target/release/rally-core | grep -o 'GLIBC_[0-9.]*' | sort -Vu | tail -1
for v in 0.9.1 0.9.2; do
  d=w/deb$v; dpkg-deb -R w/a.deb $d
  cp -r app/. $d/opt/sugar-chat/resources/app/
  cp core/target/release/rally-core $d/opt/sugar-chat/resources/app/
  sed -i "s/\"0.9.1\"/\"$v\"/" $d/opt/sugar-chat/resources/app/package.json
  sed -i "s/^Version: .*/Version: $v/" $d/DEBIAN/control
  chmod -R a+rX $d; chmod 4755 $d/opt/sugar-chat/chrome-sandbox
  dpkg-deb -Zzstd -z3 --root-owner-group --build $d out/Sugar-$v-amd64.deb
  sed "s/^Version: .*/Version: $v/" sugar.spec > w/$v.spec
  mv $d/DEBIAN w/DEBIAN$v
  rpmbuild -bb --define "_topdir $root/w/rpm$v" --define "sugardir $root/$d" w/$v.spec
  cp w/rpm$v/RPMS/x86_64/*.rpm out/
done
mkdir -p w/s/stage/windows; 7z x -y -ow/s/stage/windows w/a.exe >/dev/null
rm -rf w/s/stage/windows/\$PLUGINSDIR w/s/stage/windows/Uninstall.exe; ls w/s/stage/windows
cp -r app/. w/s/stage/windows/resources/app/
cp core/target/x86_64-pc-windows-gnu/release/rally-core.exe w/s/stage/windows/resources/app/
cp setup.nsi wizard.bmp sugar.ico w/s/stage/
cd w/s/stage
python3 - <<'PY'
from pathlib import Path
with open('remove.nsh','w') as f:
 for p in sorted(Path('windows').rglob('*'),reverse=True):
  print(('RMDir' if p.is_dir() else 'Delete')+' "$INSTDIR\\'+str(p.relative_to('windows')).replace('/','\\')+'"',file=f)
PY
mkdir -p ../../output; makensis -V2 setup.nsi
cd $root; find . -name 'Sugar-0.9.1-Setup-x64.exe' -path '*output*' -exec cp {} out/setup.exe \;
ls -l out
sha256sum out/*

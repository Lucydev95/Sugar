#!/bin/bash
# Temporary: this branch's app on the released 1.1.0 payload, as 1.2.0. The native parts did not change.
set -eux
root=$PWD; V=1.2.0; mkdir -p out w; base=https://github.com/Lucydev95/Sugar/releases/download/v1.1.0
curl -fsSL $base/Sugar-1.1.0-amd64.deb -o w/a.deb; curl -fsSL $base/Sugar-1.1.0-Setup-x64.exe -o w/a.exe
npm install --ignore-scripts --no-audit --no-save playwright@1.66.1 && npx playwright install --with-deps chromium-headless-shell >/dev/null
node store/logos.js out/logos & logos=$!
npm ci --prefix branding --ignore-scripts --no-audit --no-fund
7z x -y -ow/u w/a.exe >/dev/null; mv w/u/sugar-update/new w/old; rm -f w/old/Uninstall.exe; ls w/old
( d=w/deb; dpkg-deb -R w/a.deb $d; cp -r app/. $d/opt/sugar-chat/resources/app/; cp sugar-chat.desktop $d/usr/share/applications/
  sed -i "s/\"1.1.0\"/\"$V\"/" $d/opt/sugar-chat/resources/app/package.json; sed -i "s/^Version: .*/Version: $V/" $d/DEBIAN/control
  chmod -R a+rX $d; chmod 4755 $d/opt/sugar-chat/chrome-sandbox
  dpkg-deb -Zzstd -z3 --root-owner-group --build $d out/Sugar-$V-amd64.deb
  sed "s/^Version: .*/Version: $V/" sugar.spec > w/v.spec; mv $d/DEBIAN w/DEBIAN
  rpmbuild -bb --define "_topdir $root/w/rpm" --define "sugardir $root/$d" w/v.spec; cp w/rpm/RPMS/x86_64/*.rpm out/ ) & lin=$!
s=w/s/stage; mkdir -p $s; cp -r w/old $s/windows; cp -r app/. $s/windows/resources/app/
sed -i "s/\"1.1.0\"/\"$V\"/" $s/windows/resources/app/package.json
node branding/brand.js $s/windows/-Sugar-.exe $V
cp setup.nsi swap.nsh list-files.py wizard.bmp sugar.ico $s/; sed -i "s/VERSION \"1.1.0\"/VERSION \"$V\"/" $s/setup.nsi
(cd $s; python3 list-files.py; mkdir -p ../../output ../output; makensis -V2 -WX setup.nsi); find w -name "Sugar-$V-Setup-x64.exe" -exec cp {} out/ \;
wait $logos; wait $lin
mkdir -p store-in; mv w/old store-in/old; mv $s/windows store-in/new; mv out/logos store-in/logos
ls -l out store-in; ls out/*.exe out/*.rpm out/*.deb

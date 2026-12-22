#!/bin/bash
# Temporary: the published 1.0.0 Windows files with this branch's app and program name, as fake later versions.
set -eux
root=$PWD; mkdir -p out w; rel=https://github.com/Lucydev95/Sugar/releases/download
curl -fsSL $rel/v1.0.0/Sugar-1.0.0-Setup-x64.exe -o out/Sugar-1.0.0-Setup-x64.exe
curl -fsSL $rel/v0.9.1/Sugar-0.9.1-Setup-x64.exe -o out/Sugar-0.9.1-Setup-x64.exe
7z x -y -ow/x out/Sugar-1.0.0-Setup-x64.exe >/dev/null
mv w/x/sugar-update/new w/win; rm -f w/win/Uninstall.exe
cp -r app/. w/win/resources/app/
npm ci --prefix branding --ignore-scripts --no-audit --no-fund
for v in 1.0.1 1.0.2 1.0.3; do
  s=w/s$v/stage; mkdir -p $s w/output; cp -r w/win $s/windows
  sed -i "s/\"1.0.0\"/\"$v\"/" $s/windows/resources/app/package.json
  node branding/brand.js $s/windows/-Sugar-.exe $v
  cp setup.nsi swap.nsh list-files.py wizard.bmp sugar.ico $s/
  sed -i "s/VERSION \"1.0.0\"/VERSION \"$v\"/" $s/setup.nsi
  [ $v != 1.0.2 ] || sed -i '1i throw Error("Broken on purpose");' $s/windows/resources/app/main.js
  [ $v != 1.0.3 ] || sed -i "s|^  !insertmacro SugarFiles SwapFile|&\n  System::Call 'kernel32::TerminateProcess(p -1, i 9)'|" $s/setup.nsi
  (cd $s; python3 list-files.py; mkdir -p ../../output ../output; makensis -V2 setup.nsi)
  find w -name "Sugar-$v-Setup-x64.exe" -exec cp {} out/ \;
done
ls -l out; [ $(ls out | wc -l) = 5 ]

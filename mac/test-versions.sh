#!/bin/bash
# After package.sh: makes the next patch version, and one that does not start,
# for mac-update-test.js. Changes app/ for a moment, so only run it on a copy.
set -eu
next() { node -p "'$1'.split('.').map((x, i) => i < 2 ? x : +x + $2).join('.')"; }
now=$(node -p 'require("./app/package.json").version')
one=$(next "$now" 1) two=$(next "$now" 2)
sed -i '' "s/\"$now\"/\"$one\"/" app/package.json
bash mac/package.sh "$1"
sed -i '' "s/\"$one\"/\"$two\"/" app/package.json
cp app/main.js main.js.keep
{ echo 'throw Error("Broken on purpose");'; cat main.js.keep; } >app/main.js
bash mac/package.sh "$1"
mv main.js.keep app/main.js
sed -i '' "s/\"$two\"/\"$now\"/" app/package.json

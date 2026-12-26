# Downloads Electron for one kind of Mac: arm64 (Apple chips) or x64 (Intel).
set -eu
version=45.8.2
file=electron-v$version-darwin-$1.zip
base=https://github.com/electron/electron/releases/download/v$version
curl -fsSL "$base/SHASUMS256.txt" -o mac-sums
test -s "$file" || curl -fsSL "$base/$file" -o "$file"
grep -F "*$file" mac-sums | shasum -a 256 -c -
rm -rf "mac-electron-$1"
ditto -xk "$file" "mac-electron-$1"

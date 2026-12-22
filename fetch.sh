set -e
base=https://github.com/electron/electron/releases/download/v45.8.2
curl -fsSL "$base/SHASUMS256.txt" > sums
for os in linux win32; do
 file=electron-v45.8.2-$os-x64.zip
 test -s "$file" || curl -fsSL "$base/$file" -o "$file"
 grep -F "*$file" sums | sha256sum -c -
 unzip -qo "$file" -d "$os"
done
# Names the Windows program while packaging.
npm ci --prefix branding --ignore-scripts --no-audit --no-fund

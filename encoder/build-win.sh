#!/bin/bash
# Run from encoder/ with MinGW-w64 POSIX, nasm, cmake and pkg-config on PATH.
set -eu
tar xf ffmpeg.tar.xz
tar xf nv.tar.gz
tar xf vpl.tar.gz
tar xf amf-headers.tar.gz
cmake -S libvpl-2.13.0 -B build -DCMAKE_SYSTEM_NAME=Windows -DCMAKE_C_COMPILER=x86_64-w64-mingw32-gcc-posix -DCMAKE_CXX_COMPILER=x86_64-w64-mingw32-g++-posix -DCMAKE_RC_COMPILER=x86_64-w64-mingw32-windres -DCMAKE_INSTALL_PREFIX="$PWD/prefix" -DBUILD_SHARED_LIBS=OFF -DBUILD_EXAMPLES=OFF
cmake --build build -j4 --target install
bash configure-win.sh

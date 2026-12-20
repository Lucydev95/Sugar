set -eu
export PATH=$PWD/../mingw/usr/bin:$PWD/tools/usr/bin:$PATH
export PKG_CONFIG_LIBDIR=$PWD/prefix/lib/pkgconfig
mkdir -p prefix/include "$PKG_CONFIG_LIBDIR"
cp -r AMF-1.4.35/amf/public/include/. prefix/include/AMF/
cp -r nv-codec-headers-n12.2.72.0/include/ffnvcodec prefix/include/
sed "s|@@PREFIX@@|$PWD/prefix|" nv-codec-headers-n12.2.72.0/ffnvcodec.pc.in > "$PKG_CONFIG_LIBDIR/ffnvcodec.pc"
p=$PWD/prefix
printf 'Name: vpl\nDescription: Intel Video Processing Library\nVersion: 2.13.0\nCflags: -I%s/include -I%s/include/vpl\nLibs: -L%s/lib -lvpl -lstdc++ -lole32 -lgdi32 -luuid -lwinpthread\n' "$p" "$p" "$p" > "$PKG_CONFIG_LIBDIR/vpl.pc"
mkdir -p ffbuild-win
cd ffbuild-win
../ffmpeg-7.1.2/configure --arch=x86_64 --target-os=mingw32 --cross-prefix=x86_64-w64-mingw32- --cc=x86_64-w64-mingw32-gcc-posix --cxx=x86_64-w64-mingw32-g++-posix --pkg-config=pkg-config --extra-cflags="-I$p/include" --extra-ldflags="-static" --disable-everything --disable-autodetect --disable-network --disable-debug --disable-doc --disable-ffprobe --disable-ffplay --disable-avdevice --disable-postproc --enable-protocol=pipe --enable-demuxer=rawvideo --enable-decoder=rawvideo --enable-filter=scale,format --enable-muxer=flv,ivf --enable-encoder=h264_nvenc,av1_nvenc,h264_amf,av1_amf,h264_qsv,av1_qsv --enable-nvenc --enable-ffnvcodec --enable-amf --enable-libvpl --enable-d3d11va --enable-dxva2 --enable-w32threads
make -j4 ffmpeg.exe

#!/usr/bin/env bash
set -euo pipefail

source_root="${1:?source root}"
build_root="${2:?build root}"
output="${3:?output directory}"
jobs="${QIANXUN_MEDIA_JOBS:-2}"
unset CC CXX CFLAGS CXXFLAGS LDFLAGS AR RANLIB NM STRIP
prefix="$build_root/prefix"
mkdir -p "$prefix" "$build_root/zlib" "$build_root/x264" "$build_root/x265" "$build_root/ffmpeg" "$output/licenses"

export SOURCE_DATE_EPOCH=1763923200
export PKG_CONFIG_LIBDIR="$prefix/lib/pkgconfig"
export PKG_CONFIG_PATH="$PKG_CONFIG_LIBDIR"
cp -a "$source_root/zlib/." "$build_root/zlib/"
cd "$build_root/zlib"
make -f win32/Makefile.gcc PREFIX=x86_64-w64-mingw32- -j"$jobs" libz.a
mkdir -p "$prefix/include" "$prefix/lib"
cp zlib.h zconf.h "$prefix/include/"
cp libz.a "$prefix/lib/"

cd "$build_root/x264"
"$source_root/native-x264/configure" \
  --host=x86_64-w64-mingw32 --cross-prefix=x86_64-w64-mingw32- \
  --prefix="$prefix" --enable-static --disable-cli
make -j"$jobs"
make install-lib-static

cmake -S "$source_root/native-x265/source" -B "$build_root/x265" \
  -DCMAKE_SYSTEM_NAME=Windows -DCMAKE_SYSTEM_PROCESSOR=x86_64 \
  -DCMAKE_C_COMPILER=x86_64-w64-mingw32-gcc \
  -DCMAKE_CXX_COMPILER=x86_64-w64-mingw32-g++ \
  -DCMAKE_RC_COMPILER=x86_64-w64-mingw32-windres \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$prefix" \
  -DENABLE_SHARED=OFF -DENABLE_CLI=OFF -DENABLE_ASSEMBLY=OFF
cmake --build "$build_root/x265" --parallel "$jobs"
cmake --install "$build_root/x265"
# x265 records the compiler's implicit shared exception runtime in its .pc
# file. Select the corresponding static exception runtime for this static bundle.
sed -i 's/-lgcc_s/-lgcc_eh/g' "$prefix/lib/pkgconfig/x265.pc"

cd "$build_root/ffmpeg"
"$source_root/native-ffmpeg/configure" \
  --target-os=mingw32 --arch=x86_64 --enable-cross-compile \
  --cross-prefix=x86_64-w64-mingw32- --pkg-config=pkg-config \
  --pkg-config-flags=--static --disable-autodetect \
  --enable-gpl --enable-version3 --enable-libx264 --enable-libx265 --enable-zlib \
  --disable-shared --enable-static --disable-debug --disable-doc --disable-ffplay \
  --disable-network --disable-protocols --enable-protocol=file,pipe \
  --extra-version=qianxun-source-build \
  --extra-cflags="-I$prefix/include" \
  --extra-ldflags="-L$prefix/lib -static -static-libgcc -static-libstdc++" \
  --extra-libs="-static -lstdc++ -lwinpthread"
make -j"$jobs" ffmpeg.exe ffprobe.exe
cp ffmpeg.exe ffprobe.exe "$output/"
cp "$source_root/native-ffmpeg/COPYING.GPLv3" "$output/LICENSE"
cp "$source_root/native-x264/COPYING" "$output/licenses/x264-COPYING.txt"
cp "$source_root/native-x265/COPYING" "$output/licenses/x265-COPYING.txt"
cp "$source_root/zlib/README" "$output/licenses/zlib-README.txt"
cp /usr/share/doc/mingw-w64-common/copyright "$output/licenses/mingw-w64-copyright.txt"
cp /usr/share/doc/gcc-mingw-w64-base/copyright "$output/licenses/gcc-mingw-copyright.txt"
cp config.h config_components.h ffbuild/config.log ffbuild/config.mak "$output/"
for binary in "$output/ffmpeg.exe" "$output/ffprobe.exe"; do
  x86_64-w64-mingw32-objdump -p "$binary" | awk '/DLL Name:/{print $3}' > "$binary.imports.txt"
  if grep -Eiq 'libgcc|libstdc\+\+|libwinpthread|msys|cygwin' "$binary.imports.txt"; then
    cat "$binary.imports.txt" >&2
    echo 'The media runtime must not require compiler or POSIX emulation DLLs' >&2
    exit 1
  fi
done

#!/bin/bash
set -u

dir=$1
missing=0
for lib in \
  ios/libs/libtgfx.xcframework/Info.plist \
  ios/libs/libtgfx.xcframework/{ios-arm64,ios-arm64_x86_64-simulator}/libtgfx-ios.a \
  android/libs/{armeabi-v7a,arm64-v8a,x86,x86_64}/libtgfx.a \
  android/libs-vulkan/{armeabi-v7a,arm64-v8a,x86,x86_64}/libtgfx.a \
  cpp/third_party/tgfx/include/tgfx/core/Canvas.h; do
  if [ -f "$dir/$lib" ]; then
    ls -lh "$dir/$lib"
  else
    echo "::error::$dir/$lib is missing" >&2
    missing=1
  fi
done
exit $missing

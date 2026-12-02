#!/bin/bash
set -eo pipefail

platform=$1
if [ "$platform" != ios ] && [ "$platform" != android ]; then
  echo "usage: bun run test:ios | bun run test:android" >&2
  exit 2
fi

app=$(cd "$(dirname "$0")/.." && pwd)
bundle=com.example.tgfxnitroui
port=18474
timeout=${SUITE_TIMEOUT:-900}
out="$app/.nitro/suite"
log="$out/$platform.log"
mkdir -p "$out"
: > "$log"
cd "$app"

pids=()
cleanup() {
  for pid in ${pids[@]+"${pids[@]}"}; do
    kill "$pid" 2> /dev/null || true
  done
}
trap cleanup EXIT

bun scripts/fixture-server.ts "$port" > "$out/fixtures.log" 2>&1 &
pids+=($!)
bun run nitro-ui prepare

if [ "$platform" = ios ]; then
  device=$IOS_SIMULATOR
  if [ -z "$device" ]; then
    booted=$(xcrun simctl list devices booted | grep -Eo '[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}' || true)
    if [ "$(echo "$booted" | grep -c .)" != 1 ]; then
      echo "Boot one simulator, or set IOS_SIMULATOR to the UDID of the one to use." >&2
      exit 1
    fi
    device=$booted
  fi
  xcodebuild -project ios/NitroUI.xcodeproj -scheme NitroUI -configuration Release \
    -destination "platform=iOS Simulator,id=$device" -derivedDataPath .nitro/build \
    CODE_SIGNING_ALLOWED=NO ONLY_ACTIVE_ARCH=YES -quiet build
  xcrun simctl terminate "$device" "$bundle" > /dev/null 2>&1 || true
  xcrun simctl install "$device" .nitro/build/Build/Products/Release-iphonesimulator/NitroUI.app
  xcrun simctl spawn "$device" log stream --level debug --style compact \
    --predicate "subsystem == \"$bundle\" AND category == \"JavaScript\"" > "$log" 2>&1 &
  pids+=($!)
  sleep 2
  xcrun simctl launch "$device" "$bundle" > /dev/null
else
  export ANDROID_HOME=${ANDROID_HOME:-$HOME/Library/Android/sdk}
  export PATH="$ANDROID_HOME/platform-tools:$PATH"
  serial=$ANDROID_SERIAL
  if [ -z "$serial" ]; then
    attached=$(adb devices | awk 'NR > 1 && $2 == "device" { print $1 }')
    if [ "$(echo "$attached" | grep -c .)" != 1 ]; then
      echo "Connect one device, or set ANDROID_SERIAL to the adb serial of the one to use." >&2
      exit 1
    fi
    serial=$attached
  fi
  adb -s "$serial" reverse "tcp:$port" "tcp:$port" > /dev/null
  adb -s "$serial" logcat -c
  adb -s "$serial" logcat -v brief -s NitroUI:V > "$log" 2>&1 &
  pids+=($!)
  bun run nitro-ui android --release --device "$serial"
fi

waited=0
until grep -q "TGFX_TESTS total=" "$log"; do
  if grep -q "TGFX_CRASH" "$log"; then
    grep -o "TGFX_CRASH.*" "$log" | head -1 >&2
    echo "The suite crashed. The log is in $log." >&2
    exit 1
  fi
  if [ "$waited" -ge "$timeout" ]; then
    echo "No TGFX_TESTS summary after ${timeout}s. The log is in $log." >&2
    exit 1
  fi
  sleep 3
  waited=$((waited + 3))
done

summary=$(grep -o "TGFX_TESTS total=.*" "$log" | tail -1)
grep -o "TGFX_TEST status=failed.*" "$log" || true
echo "$summary"
echo "The full log is in $log."
case "$summary" in
  *"total=0 "*) exit 1 ;;
  *" failed=0 "*) exit 0 ;;
  *) exit 1 ;;
esac

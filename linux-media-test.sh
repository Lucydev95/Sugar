#!/bin/bash
# Run only in an isolated Linux test environment with X11, PulseAudio and Openbox.
set -eu
top=$PWD
root=$(mktemp -d "$top/test-devices.XXXXXX")
export HOME=$root XDG_RUNTIME_DIR=$root XDG_CONFIG_HOME=$root/config XDG_CACHE_HOME=$root/cache
mkdir -p "$XDG_CACHE_HOME" "$XDG_CONFIG_HOME"
export PULSE_SERVER="unix:$root/audio"
export DISPLAY="${SUGAR_TEST_DISPLAY:-:92}"
if xdpyinfo >/dev/null 2>&1; then echo 'Choose an unused X display with SUGAR_TEST_DISPLAY';exit 1;fi
Xvfb "$DISPLAY" -screen 0 1920x1080x24 -nolisten tcp >"$root/screen.log" 2>&1 &
screen=$!
trap 'kill "$screen" ${sound:-} ${wm:-} 2>/dev/null || true' EXIT
sleep 1
kill -0 "$screen"
openbox --sm-disable >"$root/window.log" 2>&1 &
wm=$!
cat >"$root/audio.pa" <<END
load-module module-native-protocol-unix socket=$root/audio auth-anonymous=1
load-module module-null-sink sink_name=phones sink_properties=device.description=Headphones
load-module module-null-sink sink_name=speakers sink_properties=device.description=Speakers
END
for spec in GameAudio:500 Studio_Mic:600 USB_Mic:440;do
 name=${spec%:*}
 cat >>"$root/audio.pa" <<END
load-module module-null-sink sink_name=${name}feed rate=48000
load-module module-sine sink=${name}feed frequency=${spec#*:}
load-module module-remap-source master=${name}feed.monitor source_name=$name source_properties=device.description=$name
END
done
cat >>"$root/audio.pa" <<END
set-default-sink phones
set-default-source USB_Mic
END
pulseaudio --exit-idle-time=-1 --use-pid-file=no -nF "$root/audio.pa" >"$root/audio.log" 2>&1 &
sound=$!
sleep 2
pactl list short sources
node app-audio-test.js
node device-extra.js
node options-test.js
node capture-test.js

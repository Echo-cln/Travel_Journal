#!/usr/bin/env bash
set -euo pipefail
mkdir -p evidence
apk=$(find build-artifact -name app-debug.apk -print -quit)
adb install -r "$apk"
adb shell am start -W -n cn.edu.scut.fieldatlas/.MainActivity | tee evidence/start.txt
sleep 15
adb exec-out screencap -p > evidence/01-map.png
adb shell uiautomator dump /sdcard/window.xml >/dev/null
adb pull /sdcard/window.xml evidence/map.xml >/dev/null
# Locate accessible buttons using their actual device bounds.
tap_label() {
  adb shell uiautomator dump /sdcard/window.xml >/dev/null
  adb pull /sdcard/window.xml evidence/window.xml >/dev/null
  read -r x y < <(python3 - "$1" <<'PY'
import re,sys,xml.etree.ElementTree as ET
for n in ET.parse('evidence/window.xml').iter('node'):
    if any(v.strip().endswith(sys.argv[1]) for v in (n.get('text',''),n.get('content-desc',''))):
        x,y,X,Y=map(int,re.findall(r'\d+',n.get('bounds','')))
        print((x+X)//2,(y+Y)//2);break
else: raise SystemExit('button unavailable')
PY
)
  adb shell input tap "$x" "$y"
}
tap_label '预报'
sleep 2
adb exec-out screencap -p > evidence/02-forecast.png
tap_label '足迹'
sleep 2
adb exec-out screencap -p > evidence/03-journal.png
tap_label '地图'
sleep 1
tap_label '记录到访'
sleep 1
adb exec-out screencap -p > evidence/04-visit-form.png
adb shell input keyevent KEYCODE_BACK
sleep 1
tap_label '定位'
sleep 2
adb exec-out screencap -p > evidence/05-location-permission.png
adb logcat -d -s AndroidRuntime > evidence/android-runtime.txt
if grep -q 'FATAL EXCEPTION' evidence/android-runtime.txt; then exit 1; fi

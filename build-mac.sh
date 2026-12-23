#!/bin/bash
# macOS (Apple Silicon) build: Ритм.app + Ritm-macOS.zip (for updates) + Ритм.dmg
set -e
cd "$(dirname "$0")"
VER=$(grep -o 'appVersion = "[^"]*"' server/main.go | cut -d'"' -f2)
OUT=build/mac
APP="$OUT/Ритм.app"
rm -rf "$OUT" && mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
(cd server && CGO_ENABLED=1 MACOSX_DEPLOYMENT_TARGET=11.0 GOOS=darwin GOARCH=arm64 go build -trimpath -ldflags "-s -w" -o "../$APP/Contents/MacOS/ritm" .)
cp assets/ritm.icns "$APP/Contents/Resources/ritm.icns"
cat > "$APP/Contents/Info.plist" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleExecutable</key><string>ritm</string>
  <key>CFBundleIdentifier</key><string>app.ritm.planner</string>
  <key>CFBundleName</key><string>Ритм</string>
  <key>CFBundleDisplayName</key><string>Ритм</string>
  <key>CFBundleIconFile</key><string>ritm</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VER</string>
  <key>CFBundleVersion</key><string>$VER</string>
  <key>CFBundleDevelopmentRegion</key><string>ru</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>LSUIElement</key><true/>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSMicrophoneUsageDescription</key><string>Ритм записывает голосовую заметку только после вашего нажатия на кнопку записи и хранит её локально.</string>
  <key>NSSpeechRecognitionUsageDescription</key><string>Ритм распознаёт русскую речь из голосовой заметки прямо на Mac, чтобы сохранить текст. Аудио не отправляется в облако.</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
</dict></plist>
PL
python3 tools/pack_mac.py "$OUT" "$VER"
ls -la "$OUT"

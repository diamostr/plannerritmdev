#!/bin/bash
set -e
cd "$(dirname "$0")"
mkdir -p build
D=server/dist
rm -rf $D && mkdir -p $D
(cd web && npx tailwindcss -c tailwind.config.js -i src/input.css -o ../$D/app.css --minify 2>&1 | grep -v "Browserslist\|update-browserslist\|npx update" || true)
cp -r web/src/js web/src/fonts web/src/index.html web/src/icon.svg $D/
cd server
go build -o ../build/ritm-linux .
GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-H=windowsgui -s -w" -o "../build/Ритм.exe" .
ls -la ../build
cd .. && node tools/seticon.js "build/Ритм.exe" assets/ritm.ico

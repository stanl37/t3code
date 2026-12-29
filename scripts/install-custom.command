#!/bin/zsh
# Double-click to install the build in release/custom. Waits for you to quit T3, then opens the new app.
set -e
cd "${0:A:h}/.."
app="${T3_APPS:-/Applications}/T3 Code (Custom).app"
zip=(release/custom/*-arm64.zip)
new=$(mktemp -d)
print "Checking the new build..."
ditto -x -k "$zip" "$new"
codesign --verify --deep --strict "$new/${app:t}"
running() { ps -axo comm= | grep -qE '^/Applications/T3 Code \((Beta|Custom)\)\.app/Contents/MacOS/T3 Code'; }
running && print "Quit T3 Code with Cmd+Q when your chats are done. This window will do the rest."
while running; do sleep 1; done
rm -rf release/previous-app && mkdir -p release/previous-app
[ -d "$app" ] && mv "$app" release/previous-app/
ditto "$new/${app:t}" "$app" && codesign --verify --deep --strict "$app" || {
  rm -rf "$app"; mv release/previous-app/*.app "$app"
  print "The install failed, so the app you had is back."; exit 1
}
rm -rf "$new"
print "Installed. The app you had is in $PWD/release/previous-app."
[ -n "$T3_APPS" ] || open "$app"

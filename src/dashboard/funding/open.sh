#!/bin/zsh -l
# Opens the funding dashboard. The Dock icon runs this (see make-app.sh).
# If it's already running, this only opens the page. The server stops by itself ten minutes after
# the page is closed (FUNDING_STOP_AFTER, see storage.mjs).
cd "${0:A:h}/../../.."
url="http://localhost:4610/dashboard/funding"
running() { curl --silent --fail --max-time 10 --output /dev/null "$url" }
stop() { print -u2 "$1"; exit 1 }

if ! running; then
  command -v node > /dev/null || stop "Node.js isn't installed on this laptop."
  [[ -x node_modules/.bin/astro ]] || stop "Run npm install in $PWD first."
  mkdir -p private
  FUNDING_STOP_AFTER=10 nohup node_modules/.bin/astro dev --port 4610 < /dev/null > private/server.log 2>&1 &!
  for i in {1..60}; do
    sleep 0.5
    running && break
  done
  running || stop "It didn't start in time. What went wrong is in $PWD/private/server.log."
fi
open "$url"

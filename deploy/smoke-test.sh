#!/usr/bin/env bash
# Starts a built bskyweb and checks what a browser needs from it:
#   deploy/smoke-test.sh bskyweb/bskyweb
set -euo pipefail

BIN=$(realpath "$1")
STATIC=$(cd "$(dirname "$0")/../bskyweb/static" && pwd)
URL=http://127.0.0.1:18100

# From an empty folder: the binary has to work without the repository.
cd "$(mktemp -d)"
HTTP_ADDRESS=127.0.0.1:18100 METRICS_HTTP_ADDRESS=127.0.0.1:19100 \
  ATP_APPVIEW_HOST=https://public.api.bsky.app "$BIN" serve >server.log 2>&1 &
trap 'kill $! 2>/dev/null || true' EXIT
curl -fsS --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null "$URL/"

failed=0
count=0
check() { # path, expected content type
  local got
  # bskyweb limits requests per client, so ask as a new one (a documentation
  # address) every time.
  count=$((count + 1))
  got=$(curl -sS -o /dev/null -w '%{http_code} %{content_type}' \
    -H "X-Forwarded-For: 203.0.113.$((count % 250 + 1))" "$URL$1")
  if [[ "$got" == "200 $2"* ]]; then
    echo "ok   $1"
  else
    echo "FAIL $1: $got"
    failed=1
  fi
}

for path in / /news /news/outlets /newsroom /frontpage /settings/network-services \
  /starter-pack/create /moderation/inbox; do
  check "$path" text/html
done
# Every script, at the root (lazy chunks) and one under /static (the page).
for file in "$STATIC"/_expo/static/js/web/*.js; do
  check "/_expo/static/js/web/$(basename "$file")" text/javascript
done
check "/static/_expo/static/js/web/$(basename "$file")" text/javascript
font=$(basename "$(find "$STATIC/assets/assets/fonts/inter" -name 'InterVariable.*.woff2' | head -n 1)")
check "/assets/assets/fonts/inter/$font" font/woff2
# The Android app may open our links only if this is there
check /.well-known/assetlinks.json application/json

((failed == 0)) || tail -n 20 server.log
exit "$failed"

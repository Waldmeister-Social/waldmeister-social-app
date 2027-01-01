#!/usr/bin/env bash
# Prints the info.json of a signed APK, which src/features/appUpdate reads:
#   scripts/android-update-info.sh <apk> <version> <version code>
# NOTES (shown in the app) and URGENT (true or false) come from the environment.
set -euo pipefail

jq -n \
  --arg file "$(basename "$1")" \
  --arg version "$2" \
  --argjson versionCode "$3" \
  --argjson size "$(stat -c %s "$1")" \
  --arg sha256 "$(sha256sum "$1" | cut -d' ' -f1)" \
  --arg notes "${NOTES:-}" \
  --argjson urgent "${URGENT:-false}" \
  --arg date "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  '{$versionCode, $version, $file, $size, $sha256, $notes, $urgent, $date}'

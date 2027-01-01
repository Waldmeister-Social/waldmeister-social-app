#!/usr/bin/env bash
# Makes a prerelease on GitHub of a version that anyone may have, if there is none.
# "Android release" has tagged the commit it was built from:
#   scripts/android-github-release.sh <info.json> <directory of the APK>
set -euo pipefail

read_info() { jq -r "$1" "$info"; }

info=$1
file=$(read_info .file)
version=$(read_info .version)
code=$(read_info .versionCode)
[[ "$file" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*\.apk$ ]] || { echo "::error::invalid file name" >&2; exit 1; }
tag="android-$version-$code"

echo "$(read_info .sha256)  $2/$file" | sha256sum -c -

if gh release view "$tag" >/dev/null 2>&1; then
  echo "already on GitHub: $tag"
  exit 0
fi
gh release create "$tag" "$2/$file" \
  --verify-tag --prerelease \
  --title "Waldmeister für Android $version ($code)" \
  --notes "$(read_info .notes)

Wer die App schon hat, bekommt neue Versionen dort unter Einstellungen > Über. Zum ersten Installieren die APK auf dem Handy herunterladen und öffnen."

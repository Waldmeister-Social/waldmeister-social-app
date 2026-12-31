#!/usr/bin/env bash
# Creates the keys that sign the Android app, and stores them in the GitHub repo.
# Run once, on your own computer: scripts/android-signing-keys.sh
#
# Needs `keytool` (any Java) and `gh`, signed in as an admin of the repo. Keys that
# exist already are kept, so running it again only stores them again.
#
# KEEP A COPY of the folder it prints. Without the release key, nobody who has the
# app can update it again, and GitHub does not give it back.
set -euo pipefail
umask 077

REPO=${REPO:-Waldmeister-Social/waldmeister-social-app}
DIR=${DIR:-$HOME/waldmeister-android-keys}

for tool in keytool gh openssl base64; do
  command -v "$tool" > /dev/null || {
    echo "$tool fehlt. Bitte zuerst installieren." >&2
    exit 1
  }
done
gh auth status > /dev/null || {
  echo "Bitte zuerst mit 'gh auth login' anmelden." >&2
  exit 1
}

mkdir -p "$DIR"

create_key() {
  local name=$1
  if [ ! -f "$DIR/$name.p12" ]; then
    openssl rand -hex 24 > "$DIR/$name.password"
    KEY_PASSWORD=$(cat "$DIR/$name.password") keytool -genkeypair \
      -keystore "$DIR/$name.p12" -storetype PKCS12 -storepass:env KEY_PASSWORD \
      -alias waldmeister -keyalg RSA -keysize 4096 -validity 36500 \
      -dname 'CN=Waldmeister'
  fi
}

# $1 key, $2 name of the secrets, rest: options of `gh secret set`
store_key() {
  local name=$1 prefix=$2
  shift 2
  base64 < "$DIR/$name.p12" | tr -d '\n' |
    gh secret set "${prefix}_BASE64" --repo "$REPO" "$@"
  tr -d '\n' < "$DIR/$name.password" |
    gh secret set "${prefix}_PASSWORD" --repo "$REPO" "$@"
}

create_key release
create_key pr

# Only the default branch may use the release key, not the code of a pull request
branch=$(gh api "repos/$REPO" --jq .default_branch)
gh api --method PUT "repos/$REPO/environments/android-release" --input - > /dev/null << 'JSON'
{"deployment_branch_policy": {"protected_branches": false, "custom_branch_policies": true}}
JSON
policies="repos/$REPO/environments/android-release/deployment-branch-policies"
if ! gh api "$policies" --jq '.branch_policies[].name' | grep -qxF "$branch"; then
  gh api --method POST "$policies" -f "name=$branch" > /dev/null
fi

store_key release ANDROID_KEYSTORE --env android-release
store_key pr ANDROID_PR_KEYSTORE

echo
echo "Fertig. Die Schlüssel liegen in $DIR"
echo "Bitte diesen Ordner jetzt sichern, z. B. im Passwortmanager:"
echo "Geht release.p12 oder das Passwort dazu verloren, kann niemand die App mehr aktualisieren."

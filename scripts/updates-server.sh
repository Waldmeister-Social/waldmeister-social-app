#!/usr/bin/env bash
# Runs a command of deploy/waldmeister-updates on the server, for GitHub Actions:
#   scripts/updates-server.sh publish android/arm64/beta < update.tar
set -euo pipefail

if [[ -z "${SSH_KEY:-}" || -z "${KNOWN_HOSTS:-}" || -z "${HOST:-}" ]]; then
  echo "::error::Set UPDATES_SSH_KEY, UPDATES_HOST and UPDATES_KNOWN_HOSTS on the 'android-release' environment (deploy/README.md), then run the failed job again."
  exit 1
fi

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
(umask 077 && printf '%s\n' "$SSH_KEY" >"$dir/key")
printf '%s\n' "$KNOWN_HOSTS" >"$dir/known_hosts"
# The server splits the command itself and checks every part
ssh -i "$dir/key" -p "${PORT:-22}" \
  -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes \
  -o UserKnownHostsFile="$dir/known_hosts" \
  -o ConnectTimeout=20 -o ServerAliveInterval=15 \
  "waldmeister-updates@$HOST" "$*"

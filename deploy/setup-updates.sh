#!/usr/bin/env bash
# One-time setup of updates.waldmeister.eu, safe to repeat:
#   sudo ./deploy/setup-updates.sh "ssh-ed25519 AAAA... github-updates"
#
# Uses a user and key of its own: whoever can publish an app cannot touch the
# website, and the other way round.
set -euo pipefail

KEY=${1:?usage: sudo setup-updates.sh "<public key>"}
USER_NAME=waldmeister-updates
HOME_DIR=/var/lib/waldmeister-updates
ROOT=/var/www/updates.waldmeister.eu
PASSWORDS=/etc/nginx/waldmeister-alpha.htpasswd
HERE=$(cd "$(dirname "$0")" && pwd)

[[ $EUID -eq 0 ]] || { echo "run with sudo" >&2; exit 1; }
[[ "$KEY" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [^\"]*)?$ && "$KEY" != *$'\n'* ]] || {
  echo "not an ssh-ed25519 public key" >&2
  exit 1
}
for tool in flock nginx openssl tar; do
  command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 1; }
done

id "$USER_NAME" >/dev/null 2>&1 ||
  useradd --system --user-group --no-create-home --home-dir "$HOME_DIR" --shell /bin/bash "$USER_NAME"
# No password login, but not "locked", which sshd may refuse for keys as well.
usermod -p '*' "$USER_NAME"

install -d -m 755 -o "$USER_NAME" -g "$USER_NAME" "$ROOT"
install -m 755 "$HERE/waldmeister-updates" /usr/local/bin/waldmeister-updates
install -m 755 "$HERE/waldmeister-alpha-user" /usr/local/bin/waldmeister-alpha-user

install -d -m 755 "$HOME_DIR" "$HOME_DIR/.ssh"
printf 'restrict,command="/usr/local/bin/waldmeister-updates" %s\n' "$KEY" >"$HOME_DIR/.ssh/authorized_keys"
chmod 644 "$HOME_DIR/.ssh/authorized_keys"

# Without the file, nginx answers requests for alpha with an error
if [[ ! -e "$PASSWORDS" ]]; then
  install -m 640 -o root -g "$(sed -nE 's/^ *user +([^ ;]+).*/\1/p' /etc/nginx/nginx.conf | head -1 | grep . || echo www-data)" \
    /dev/null "$PASSWORDS"
fi

echo "Done. Next: the nginx site and the first alpha user, see deploy/README.md."

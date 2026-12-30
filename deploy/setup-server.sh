#!/usr/bin/env bash
# One-time server setup, safe to repeat (also after changing files in deploy/):
#   sudo ./deploy/setup-server.sh "ssh-ed25519 AAAA... github-deploy"
set -euo pipefail

KEY=${1:?usage: sudo setup-server.sh "<public deploy key>"}
USER_NAME=waldmeister-deploy
HOME_DIR=/var/lib/waldmeister-deploy
BASE=/opt/waldmeister
HERE=$(cd "$(dirname "$0")" && pwd)

[[ $EUID -eq 0 ]] || { echo "run with sudo" >&2; exit 1; }
[[ "$KEY" =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [^\"]*)?$ && "$KEY" != *$'\n'* ]] || {
  echo "not an ssh-ed25519 public key" >&2
  exit 1
}
for tool in curl sudo flock visudo; do
  command -v "$tool" >/dev/null || { echo "missing: $tool" >&2; exit 1; }
done

id "$USER_NAME" >/dev/null 2>&1 ||
  useradd --system --user-group --no-create-home --home-dir "$HOME_DIR" --shell /bin/bash "$USER_NAME"
# No password login, but not "locked", which sshd may refuse for keys as well.
usermod -p '*' "$USER_NAME"

install -d -m 755 -o "$USER_NAME" -g "$USER_NAME" "$BASE" "$BASE/releases"
install -d -m 755 /etc/waldmeister
install -m 755 "$HERE/waldmeister-deploy" /usr/local/bin/waldmeister-deploy

# The key can run the deploy command and nothing else. Root owns the file, so a
# deploy cannot add keys.
install -d -m 755 "$HOME_DIR" "$HOME_DIR/.ssh"
printf 'restrict,command="/usr/local/bin/waldmeister-deploy" %s\n' "$KEY" >"$HOME_DIR/.ssh/authorized_keys"
chmod 644 "$HOME_DIR/.ssh/authorized_keys"

sudoers=$(mktemp)
echo "$USER_NAME ALL=(root) NOPASSWD: /usr/bin/systemctl restart waldmeister.service" >"$sudoers"
visudo -cqf "$sudoers"
install -m 440 "$sudoers" /etc/sudoers.d/waldmeister-deploy
rm -f "$sudoers"

install -m 644 "$HERE/waldmeister.service" /etc/systemd/system/waldmeister.service
systemctl daemon-reload
systemctl enable waldmeister.service

echo "Done. The first deploy starts the service."

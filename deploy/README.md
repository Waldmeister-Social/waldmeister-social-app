# Deploying waldmeister.eu

Every push to `eurosky/fork` runs `.github/workflows/deploy-server.yml`:

1. GitHub builds the web app and `bskyweb` (which embeds it) and smoke-tests the
   binary.
2. The release goes to the server over SSH, with a key that can run
   `waldmeister-deploy` and nothing else.
3. The server switches `/opt/waldmeister/current` to the new release and restarts
   the systemd service. If the new version does not come up, it goes back to the
   one before.

nginx proxies to the service on `127.0.0.1:8101`. The server needs no Node, pnpm,
Go or checkout of this repository to run it.

## Setup

On the server (ARM64 Linux with systemd; for x86_64, change `runs-on` and `GOARCH` in the
workflow), in an up-to-date checkout:

```bash
ssh-keygen -t ed25519 -N '' -C github-deploy -f ~/github-deploy
sudo ./deploy/setup-server.sh "$(cat ~/github-deploy.pub)"
```

If sshd has an `AllowUsers` list, add `waldmeister-deploy` to it.

On GitHub, under Settings > Environments, create the environment `waldmeister`,
limit its deployment branches to `eurosky/fork`, and add:

| Kind     | Name                 | Value                                                           |
| -------- | -------------------- | --------------------------------------------------------------- |
| Secret   | `DEPLOY_SSH_KEY`     | content of `~/github-deploy` (then delete the file)             |
| Variable | `DEPLOY_HOST`        | host name or IPv4 address of the server                         |
| Variable | `DEPLOY_KNOWN_HOSTS` | output of `ssh-keyscan -t ed25519 <DEPLOY_HOST>` on the server  |
| Variable | `DEPLOY_PORT`        | SSH port, only if it is not 22 (then also `ssh-keyscan -p`)     |

Run "Deploy server" under Actions, then point nginx at the service:

```nginx
location = /oauth-client-metadata.json {
    alias /opt/waldmeister/current/oauth-client-metadata.json;
    default_type application/json;
    access_log off;
}

location / {
    proxy_pass http://127.0.0.1:8101;
    # proxy_set_header lines as before
}
```

## Operation

```bash
journalctl -u waldmeister -f                                # logs
systemctl status waldmeister
sudo -u waldmeister-deploy waldmeister-deploy rollback      # previous release
```

- Build settings (public): `deploy/web-build.env`
- Server settings: `/etc/waldmeister/bskyweb.env`, e.g. `ATP_APPVIEW_HOST=...`,
  then `sudo systemctl restart waldmeister`
- After changing `waldmeister-deploy`, `waldmeister.service` or
  `setup-server.sh`, run the setup script again. Deploys do not update them.

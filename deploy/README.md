# Deploying waldmeister.eu

The server for updates of the app has a section [of its own](#updateswaldmeistereu).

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

## updates.waldmeister.eu

Serves the versions of the Android app, one directory per channel:

```
/android/arm64/latest/info.json        newest stable version
/android/arm64/latest/waldmeister.apk  the same as a file, for the first installation
/android/arm64/beta/...
/android/arm64/alpha/...               name and password needed
```

These are static files. "Android release" and "Android promote" (see
[docs/android.md](../docs/android.md)) put them there over SSH, with a user and key of their
own that can run `waldmeister-updates` and nothing else.

### Setup

1. Point `updates.waldmeister.eu` at the server in the DNS.
2. On the server, in an up-to-date checkout:

   ```bash
   ssh-keygen -t ed25519 -N '' -C github-updates -f ~/github-updates
   sudo ./deploy/setup-updates.sh "$(cat ~/github-updates.pub)"

   sudo cp deploy/updates.nginx.conf /etc/nginx/sites-available/updates.waldmeister.eu
   sudo ln -s ../sites-available/updates.waldmeister.eu /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx --redirect -d updates.waldmeister.eu
   ```

   Create alpha users only after the certificate, so that no password travels unencrypted.
   If sshd has an `AllowUsers` list, add `waldmeister-updates` to it.
3. On GitHub, add to the environment `android-release`:

   | Kind     | Name                  | Value                                                    |
   | -------- | --------------------- | -------------------------------------------------------- |
   | Secret   | `UPDATES_SSH_KEY`     | content of `~/github-updates` (then delete the file)     |
   | Variable | `UPDATES_HOST`        | as `DEPLOY_HOST`                                         |
   | Variable | `UPDATES_KNOWN_HOSTS` | as `DEPLOY_KNOWN_HOSTS`                                  |
   | Variable | `UPDATES_PORT`        | as `DEPLOY_PORT`, only if the SSH port is not 22         |

### Who gets alpha versions

```bash
sudo waldmeister-alpha-user add elias      # asks for a password, also to change it
sudo waldmeister-alpha-user remove elias
sudo waldmeister-alpha-user list
```

Changes apply at once. Everyone gets a name of their own, so one can be removed without a new
password for the others.

After changing `waldmeister-updates`, `waldmeister-alpha-user` or `setup-updates.sh`, run the
setup script again.

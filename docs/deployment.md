# Deployment and operations

This guide sets the site up on a new Linux host, then covers updates, backups, restores and routine checks.

A new host needs more than `docker compose up`: first a shared Docker network and a TLS reverse proxy (steps 1–3),
then `.env` (step 4) and generated secrets with the right ownership (step 5). After the first start, it needs
content (step 6).

Commands run as root (or with `sudo`) from the project directory on the server, unless noted otherwise.
Placeholders look like `<this>`.

## Architecture

```
Internet ──443──► nginx (TLS, rate limits) ──► web (Next.js, :3000) ──► mongo (:27017)
                  └─ shared Docker network        └─ internal Docker network only
                     "nginx_proxy"                   "db_network"
```

- **web**: the Next.js app with headless Chromium for PDF exports. It runs as uid 1001 on a read-only root filesystem
  with no Linux capabilities. Uploaded images are stored in `./uploads`. Port 3000 is also published on
  `127.0.0.1:3010` for local checks only.
- **mongo**: MongoDB with authentication. It has no published port, and its data is in `./data`.
- **nginx**: not part of this repository. It terminates TLS and forwards to `web` over the external Docker network
  `nginx_proxy`. You can run it on the host instead (see [Reverse proxy](#reverse-proxy)).
- Secrets are files in `./secrets/`, mounted read-only into the containers. They never go in `.env` or in images.

## 1. Prerequisites

- A Linux host with at least 2 GB RAM (the web container is capped at 1 GB and Mongo at 768 MB).
- Docker Engine with Compose v2. Use `docker compose …` with the plugin or `docker-compose …` with the standalone
  binary; both work. Check with `docker compose version` (2.20 or newer).
- A DNS record for your domain that points at the host.
- A firewall that allows only 22, 80 and 443 inbound. Docker-published ports bypass `ufw`, which is why this setup
  publishes nothing except the loopback-only port 3010.
- SSH with keys only: set `PasswordAuthentication no` and `PermitRootLogin prohibit-password`. `unattended-upgrades`
  and `fail2ban` are recommended.

## 2. Get the code

```sh
git clone <repository-url> site && cd site
```

## 3. Reverse proxy

Create the shared network once. A fixed subnet lets you pin nginx to a known address, and the app trusts the
client-IP header only from that address:

```sh
docker network create --subnet 172.30.0.0/24 --ip-range 172.30.0.128/25 nginx_proxy
```

Attach your nginx container to this network with a fixed address outside the `--ip-range`. In nginx's own
compose file:

```yaml
services:
  nginx:
    # image, ports 80/443, config and certificate volumes ...
    networks:
      nginx_proxy:
        ipv4_address: 172.30.0.10
networks:
  nginx_proxy:
    external: true
```

Order matters:
1. Get a TLS certificate first, for example with certbot in webroot mode behind an HTTP-only server block that
   serves `/.well-known/acme-challenge/`.
2. Add the site's server block shown below only after the app is running (step 6). nginx refuses to start while a
   `proxy_pass` host cannot be resolved.

The server block for the site:

```nginx
# http {} level
limit_req_zone $binary_remote_addr zone=auth:10m  rate=5r/m;
limit_req_zone $binary_remote_addr zone=api:10m   rate=10r/s;   # images are served under /api/
limit_req_zone $binary_remote_addr zone=pages:10m rate=10r/s;

server {
    listen 443 ssl;
    http2 on;                      # on nginx older than 1.25, use "listen 443 ssl http2;" instead
    server_name <domain>;
    # ssl_certificate / ssl_certificate_key ...

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    client_max_body_size 12m;
    client_body_timeout 15s;
    send_timeout 30s;
    limit_req_status 429;

    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;   # required: the app reads the client IP from this header
    proxy_set_header X-Forwarded-For   "";             # never forward client-supplied chains
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 90s;                            # an uncached PDF export can take a while

    location = /_next/image { return 404; }
    location = /api/health  { return 404; }            # only the container health check uses it
    location /_next/static/ { proxy_pass http://anatolii_tsiko:3000; }   # build assets: no limit
    # Rate-limit only the credential endpoints: /api/auth/session and /csrf are requested on every page load.
    location ~ ^/api/auth/(callback|signin)/ { limit_req zone=auth burst=5 nodelay; proxy_pass http://anatolii_tsiko:3000; }
    location /api/ { limit_req zone=api   burst=50 nodelay; proxy_pass http://anatolii_tsiko:3000; }
    location /     { limit_req zone=pages burst=50 nodelay; proxy_pass http://anatolii_tsiko:3000; }
}
server { listen 80; server_name <domain>; return 301 https://$host$request_uri; }
```

`anatolii_tsiko` is the web container's `container_name` from `docker-compose.yml`. Use the container name rather
than the service name `web`: other projects on the shared network may also have a service called `web`.

**nginx on the host instead:** use `proxy_pass http://127.0.0.1:3010;`. In this case the app sees the Docker bridge
gateway as the connecting address. Compose refuses to start with an empty `TRUSTED_PROXY_IPS`, so set it to
`127.0.0.1` for now, and correct it to the address step 7 reveals.

## 4. Settings (`.env`)

```sh
cp .env.example .env && chmod 600 .env
```

Edit `.env`:

| Variable | Required | Meaning |
| --- | --- | --- |
| `USER_FULL_NAME`, `USER_EMAIL` | yes | The owner name and email shown by the site. |
| `NEXTAUTH_URL` | yes | The public origin, such as `https://<domain>`. |
| `MONGODB_DB` | yes | The database name. It must match `--db` in step 5. |
| `TRUSTED_PROXY_IPS` | yes | nginx's address, such as `172.30.0.10`. A comma-separated list of IPs or CIDRs is accepted. Use a single address, not the shared subnet: any container on that network could otherwise fake client IPs. |
| `MONGO_IMAGE` | no | Defaults to `mongo:7.0`. When you restore existing data files, use the same major version that wrote them. |
| `CHROMIUM_NO_SANDBOX` | no | `1` only if the sandbox check in step 7 fails. |
| `WEB_TAG` | no | The image tag for the web service (default `latest`). |
| `SITE_NOINDEX` | no | `1` on a test deployment: every response carries `X-Robots-Tag: noindex, nofollow`. Off by default. |

The `*_FILE` entries point to the secret files. Keep the defaults from `.env.example`.

## 5. Secrets

This step needs only Node.js, so it runs in a throwaway container:

```sh
docker run --rm -it -v "$PWD:/w" -w /w node:24-alpine \
  node scripts/init-secrets.cjs --username <admin-login> --db <database-name>
```

It generates the session secret and the MongoDB root and app credentials. It then asks for the admin password,
which must be at least 16 characters; input is hidden. It stores only the password's scrypt hash and prints no
secrets. Keep the password in a password manager.

Then set ownership. The web container runs as uid 1001 and Mongo as uid 999. The app rejects secret files that
group or other users can read.

```sh
chown 1001:1001 secrets/auth_secret secrets/admin_username secrets/admin_password_hash secrets/mongodb_uri
chown 999:999 secrets/mongo_root_username secrets/mongo_root_password secrets/mongo_app_username secrets/mongo_app_password
chmod 0400 secrets/*; chmod 0700 secrets
mkdir -p uploads/image/resume uploads/image/portfolio
chown -R 1001:1001 uploads; chmod -R u+rwX,go-w uploads
```

To change the admin password later, write a new hash to a temporary file first. The current hash file is read-only
and owned by uid 1001.

```sh
docker run --rm -it -v "$PWD/scripts:/s:ro" -v "$PWD/secrets:/out" node:24-alpine \
  sh -c 'umask 077; node /s/hash-admin-password.cjs > /out/new_hash'
test -s secrets/new_hash && install -o 1001 -g 1001 -m 0400 secrets/new_hash secrets/admin_password_hash; rm -f secrets/new_hash
docker compose restart web
```

Changing the password does not end sessions that are already logged in; they expire after 8 hours. To log
everyone out immediately, also replace `secrets/auth_secret`, using the same ownership and mode as in the commands
above.

## 6. Start

```sh
docker compose up -d --build
docker compose ps        # wait until both services show "(healthy)"
```

When Mongo starts with an empty `./data`, it creates the root user and a `readWrite` app user for `MONGODB_DB`
from the secret files. If you bring an existing data directory instead, see
[Reuse an existing data directory](#reuse-an-existing-data-directory).

Now enable the site's server block in nginx (step 3) and reload nginx.

The site returns **503** until the database contains at least the `personalInfo` and `skills` records. To restore
existing content, see [Restore](#restore). To start from placeholder content instead, run
[the seeding step](../README.md#seed-placeholder-content) against the production database with the root
credentials. Then edit the content through the admin UI.

## 7. Checks after the first start

1. **Chromium sandbox.** Some hosts block the user namespaces Chromium's sandbox needs; Ubuntu 24.04 with AppArmor
   is one example.
   ```sh
   docker compose exec web node -e "require('puppeteer-core').launch({executablePath:process.env.PUPPETEER_EXECUTABLE_PATH,headless:true}).then(b=>{console.log('sandbox OK');return b.close()}).catch(e=>console.log('sandbox FAIL',e.message.split('\n')[0]))"
   ```
   If it prints `sandbox FAIL`, set `CHROMIUM_NO_SANDBOX=1` in `.env` and run `docker compose up -d`. The renderer
   stays isolated without the sandbox: JavaScript and all network access are disabled, it renders only public
   site data, and the container has no privileges.
2. **Client IP.** Log in at `https://<domain>/account/login`, then run:
   ```sh
   docker compose logs web | grep '"audit":"login"' | tail -1
   ```
   `ip` must be your own public address. If it is a Docker address such as `172.x.x.x`, set `TRUSTED_PROXY_IPS` to
   exactly that address and run `docker compose up -d`. While the client IP is wrong, all visitors share one
   login-throttle bucket, so a single attacker could lock out the admin.
3. **From another machine:**
   ```sh
   curl -sI https://<domain>/ | head -1                                          # 200
   curl -sI 'https://<domain>/resume.pdf' | grep -i content-type                   # application/pdf
   curl -s -o /dev/null -w '%{http_code}\n' 'https://<domain>/_next/image?url=/favicon.ico&w=64&q=75'   # 404
   nmap -Pn -p 1-65535 <server-ip>                                                # only 22, 80, 443 open
   ```

### Responsive image variants

Uploads of still JPEG, PNG and WebP images to the résumé and portfolio are stored as `<name>-<width>w.<ext>` and
get WebP copies at each of 200, 400, 800 and 1600 px that is narrower than the original (`<stored name>.w<width>.webp`).
Pages offer them through `srcset`. Images uploaded before this feature have no width in their name and are shown
as before, without `srcset`; upload them again to get the copies.

### Unused images

Replacing or removing an image in a record leaves its files in `./uploads`. List the files that no database record
mentions (a dry run, which changes nothing):

```sh
docker compose exec web node scripts/orphan-uploads.mjs
```

Add `--move` to move the listed files into `uploads/quarantine/<date>/`. Nothing is deleted. Only files older than
seven days are considered, and the script stops without moving anything if it cannot read the database or if the
database mentions none of the files. Quarantined files are not served. To restore one, move it back to the same path
under `uploads/`. Delete old quarantine folders by hand once the site has been checked; until then they are included
in upload backups. Images used only outside the database, such as in an editor draft that was never saved, count as
unused.

## 8. Backups

`scripts/backup-resume.sh` dumps the database and, optionally, archives the uploads directory. Each archive gets a
`.sha256` checksum, and archives older than 14 days are deleted. The script exits non-zero, so cron mails you, when
a dump fails or looks truncated. It does not read `.env`: pass `DB`, and `CONTAINER` if your Mongo container is not
named `anatolii_tsiko_mongo`.

Test it once the database has content: the script treats a nearly empty dump as a failure.

```sh
install -m 0700 scripts/backup-resume.sh /usr/local/sbin/
DB=<database-name> UPLOADS_DIR=$PWD/uploads /usr/local/sbin/backup-resume.sh && ls -l /root/backups
# crontab -e:
# 15 3 * * * DB=<database-name> UPLOADS_DIR=<project-dir>/uploads /usr/local/sbin/backup-resume.sh
```

Copy the archives off the server regularly, and test a restore every few months.

## Restore

The commands below stream an archive into the running Mongo container. The credentials are read inside the
container, but they are briefly visible in the host's process list while the restore runs.

```sh
gunzip -c <database-name>-<date>.archive.gz | docker compose exec -T mongo sh -c '
  mongorestore --username "$(cat /run/secrets/mongo_root_username)" \
    --password "$(cat /run/secrets/mongo_root_password)" --authenticationDatabase admin \
    --archive --drop --nsInclude="<database-name>.*"'
tar -C uploads -xzf uploads-<date>.tar.gz && chown -R 1001:1001 uploads
```

For an uncompressed archive, use `cat` instead of `gunzip -c`. If the archive was made under a different database
name, add `--nsFrom="<old-name>.*" --nsTo="<new-name>.*"` and set `--nsInclude` to the old name. Exports are
cached for up to an hour, so run `docker compose restart web` after a restore.

## Reuse an existing data directory

Mongo's first-start scripts run only on an empty `./data`. If you move an existing data directory to the host, or
generate new secrets for an existing one, create or refresh the users from the current secret files:

```sh
docker compose up -d mongo
docker compose exec -T mongo bash /usr/local/bin/bootstrap-existing-mongo
docker compose up -d
```

The script creates the root user only if the server has no users yet, and creates or updates the app user. If the
data already has users that don't match your secrets, it stops. In that case, log in with the existing
administrator and fix the accounts manually. Set `MONGO_IMAGE` to the major version that wrote the files.

Older checkouts kept secrets inline in `.env`. `scripts/migrate-env-secrets.cjs` (`--dry-run` first) moves them
into `secrets/` once and rotates them in the process.

## Updates

These commands assume the default image tag (`WEB_TAG` unset).

```sh
git pull
docker tag anatolii-web:latest anatolii-web:prev    # tag only while the running version is healthy
docker compose pull mongo
docker compose build --pull web && docker compose up -d
```

Rebuild monthly to pick up base-image and Chromium security fixes, even when the code has not changed.

**Rollback:** `docker tag anatolii-web:prev anatolii-web:latest && docker compose up -d --no-build web`.

**MongoDB major upgrades:** go one major version at a time. Before each step, set the feature compatibility
version to the current major: `db.adminCommand({ setFeatureCompatibilityVersion: "<major>.0", confirm: true })`
(the `confirm` field is required on MongoDB 7.0 and newer).

## Routine checks

- Each week, review the audit log. Every login, write, delete and upload should be your own:
  `docker compose logs --since 168h web | grep '"audit"'`
- Watch disk usage. Docker logs are capped at 3 × 10 MB per container.
- Merge dependency update PRs once CI passes.

## Troubleshooting

| Symptom | Cause |
| --- | --- |
| `required variable … is missing a value` | A required `.env` entry is missing (see step 4). |
| Pages return 500/503 and the log shows `Invalid secret file`; or every login fails, with nothing logged | Wrong owner or mode on a file in `secrets/` (see step 5). Secrets are read on first use, so the container keeps running. |
| Every page returns 503 | The database is empty or unreachable. Check `docker compose logs web` and the restore or seed step. |
| PDF requests return 503 | The render queue is full or Chromium fails to start. Run the sandbox check in step 7. |
| Login always fails after a few attempts, for everyone | The client IP is wrong (see step 7, item 2). |

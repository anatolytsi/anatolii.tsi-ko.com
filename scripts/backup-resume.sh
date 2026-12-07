#!/bin/bash
# Nightly logical backup of the app database: set DB to the MONGODB_DB value in the app's .env (default `resume`).
# Install on the server, e.g.:
#   install -m 0700 scripts/backup-resume.sh /usr/local/sbin/backup-resume.sh
#   crontab: 15 3 * * * DB=resume UPLOADS_DIR=/srv/site/uploads /usr/local/sbin/backup-resume.sh
#   DB = the MONGODB_DB value from .env; UPLOADS_DIR (optional) = the app's uploads directory, archived as well.
# Exits non-zero (cron mails the error) if the dump fails or looks truncated; keeps 14 daily archives.
set -euo pipefail
umask 077
CONTAINER=${CONTAINER:-anatolii_tsiko_mongo}
DEST=${DEST:-/root/backups}
KEEP_DAYS=${KEEP_DAYS:-14}
DB=${DB:-resume}
case "$DB" in *[!A-Za-z0-9_-]*|"") echo "backup-resume: invalid DB name" >&2; exit 1 ;; esac
mkdir -p "$DEST"
out="$DEST/$DB-$(date +%F).archive.gz"
tmp="$out.tmp"
trap 'rm -f "$tmp" "$DEST"/uploads-*.tar.gz.tmp' EXIT

# The password goes into a 0600 config file inside the container via a shell builtin (printf), so it never appears
# in any process argv on the host or in the container.
docker exec -e DB="$DB" "$CONTAINER" sh -c '
  set -e; umask 077; cfg=$(mktemp)
  trap "rm -f \"$cfg\"" EXIT
  # YAML single-quoted scalar (\047 = quote): everything is literal except a quote, which is doubled.
  printf "password: \047%s\047\n" "$(sed "s/\x27/\x27\x27/g" /run/secrets/mongo_root_password)" > "$cfg"
  mongodump --quiet --config "$cfg" --username "$(cat /run/secrets/mongo_root_username)" \
    --authenticationDatabase admin --db "$DB" --archive
' | gzip > "$tmp"

size=$(stat -c %s "$tmp")
if [ "$size" -lt 1024 ]; then
  echo "backup-resume: archive suspiciously small ($size bytes); keeping previous backups" >&2
  exit 1
fi
mv "$tmp" "$out"
sha256sum "$out" > "$out.sha256"
find "$DEST" -name "$DB-*.archive.gz*" -mtime +"$KEEP_DAYS" -delete

# Uploaded images live on disk, not in MongoDB.
if [ -n "${UPLOADS_DIR:-}" ]; then
  up="$DEST/uploads-$(date +%F).tar.gz"
  tar -C "$UPLOADS_DIR" -czf "$up.tmp" .
  mv "$up.tmp" "$up"
  sha256sum "$up" > "$up.sha256"
  find "$DEST" -name 'uploads-*.tar.gz*' -mtime +"$KEEP_DAYS" -delete
fi

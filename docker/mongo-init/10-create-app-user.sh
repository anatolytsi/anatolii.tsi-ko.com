#!/bin/bash
# Runs once, on the first start with an empty data directory, and creates the app's readWrite user.
# The mongo image's entrypoint *sources* *.sh init scripts (`. "$f"`), so the body runs in a subshell: `set -e`,
# `umask`, the cleanup trap and any exit stay local. A failure still aborts initialization, because the entrypoint
# itself runs with `set -e`.
(
  set -euo pipefail
  umask 077

  database_name="${MONGO_INITDB_DATABASE:-resume}"
  case "$database_name" in
    *[!A-Za-z0-9_-]*|'') echo 'Invalid MongoDB database name.' >&2; exit 1 ;;
  esac
  app_username="$(cat /run/secrets/mongo_app_username)"
  app_password="$(cat /run/secrets/mongo_app_password)"
  script_file="$(mktemp /tmp/create-app-user.XXXXXX.js)"
  trap 'rm -f "$script_file"' EXIT

  cat > "$script_file" <<EOF
db.getSiblingDB("$database_name").createUser({
  user: "$app_username",
  pwd: "$app_password",
  roles: [{ role: "readWrite", db: "$database_name" }],
});
EOF

  mongosh --quiet --host 127.0.0.1 --file "$script_file"
)

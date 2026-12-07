#!/bin/bash
set -euo pipefail
umask 077

database_name="${MONGO_INITDB_DATABASE:-resume}"
case "$database_name" in
  *[!A-Za-z0-9_-]*|'') echo 'Invalid MongoDB database name.' >&2; exit 1 ;;
esac
root_username="$(cat /run/secrets/mongo_root_username)"
root_password="$(cat /run/secrets/mongo_root_password)"
app_username="$(cat /run/secrets/mongo_app_username)"
app_password="$(cat /run/secrets/mongo_app_password)"
script_file="$(mktemp /tmp/bootstrap-users.XXXXXX.js)"
trap 'rm -f "$script_file"; unset root_password app_password' EXIT

cat > "$script_file" <<EOF
const admin = db.getSiblingDB("admin");
let authenticated = false;
try { const result = admin.auth("$root_username", "$root_password"); authenticated = result === 1 || result?.ok === 1; } catch (_) {}
if (!authenticated) {
  admin.createUser({ user: "$root_username", pwd: "$root_password", roles: [{ role: "root", db: "admin" }] });
  const result = admin.auth("$root_username", "$root_password");
  if (!(result === 1 || result?.ok === 1)) throw new Error("Root account verification failed");
}
const appDb = db.getSiblingDB("$database_name");
const existing = appDb.getUser("$app_username");
if (existing) appDb.updateUser("$app_username", { pwd: "$app_password", roles: [{ role: "readWrite", db: "$database_name" }] });
else appDb.createUser({ user: "$app_username", pwd: "$app_password", roles: [{ role: "readWrite", db: "$database_name" }] });
print("MongoDB application user provisioned.");
EOF

# Executed (not sourced) via `docker compose exec`; remove the credential-bearing script explicitly as well, in case
# mongosh fails.
status=0
mongosh --quiet --host 127.0.0.1 --file "$script_file" || status=$?
rm -f "$script_file"
exit "$status"

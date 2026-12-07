#!/usr/bin/env node
// Creates the secrets/ directory for a fresh installation (no existing .env secrets to migrate).
//
//   node scripts/init-secrets.cjs --username <admin-login> [--db <database-name>]
//
// Generates the NextAuth secret and MongoDB root/app credentials, then asks for the admin password on a hidden
// prompt (via hash-admin-password.cjs) and stores only its scrypt hash. Nothing secret is printed. Refuses to run if
// secrets/ already contains files. Needs only Node.js (no npm packages), so it can run in a throwaway container:
//
//   docker run --rm -it -v "$PWD:/w" -w /w node:24-alpine node scripts/init-secrets.cjs --username admin
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');

const arg = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
};
const username = arg('username');
const dbName = arg('db', 'resume');
if (!username || !/^[A-Za-z0-9._@-]{1,64}$/.test(username)) {
  console.error('Usage: node scripts/init-secrets.cjs --username <admin-login> [--db <database-name>]');
  console.error('The username may contain letters, digits, ".", "_", "@" and "-" (max 64).');
  process.exit(1);
}
if (!/^[A-Za-z0-9_-]{1,64}$/.test(dbName)) {
  console.error('The database name may contain letters, digits, "_" and "-" (max 64).');
  process.exit(1);
}
if (!process.stdin.isTTY) {
  console.error('Run this from an interactive terminal (docker run -it ...): it prompts for the admin password.');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const secretDir = path.join(root, 'secrets');
if (fs.existsSync(secretDir) && fs.readdirSync(secretDir).length > 0) {
  console.error('secrets/ already contains files. Refusing to overwrite them.');
  process.exit(1);
}
fs.mkdirSync(secretDir, { recursive: true, mode: 0o700 });
fs.chmodSync(secretDir, 0o700);

const token = (bytes) => randomBytes(bytes).toString('base64url');
const write = (name, value) => {
  const target = path.join(secretDir, name);
  fs.writeFileSync(`${target}.tmp`, `${value}\n`, { mode: 0o600, flag: 'wx' });
  fs.renameSync(`${target}.tmp`, target);
};

const appUser = `app_${token(12)}`;
const appPassword = token(48);
write('auth_secret', token(48));
write('admin_username', username);
write('mongo_root_username', `root_${token(12)}`);
write('mongo_root_password', token(48));
write('mongo_app_username', appUser);
write('mongo_app_password', appPassword);
write('mongodb_uri', `mongodb://${appUser}:${appPassword}@mongo:27017/${dbName}?authSource=${dbName}`);

// The hash script reads the password with echo off and writes only the hash to stdout, which goes into the file.
const hashPath = path.join(secretDir, 'admin_password_hash');
const fd = fs.openSync(`${hashPath}.tmp`, 'wx', 0o600);
const result = spawnSync(process.execPath, [path.join(__dirname, 'hash-admin-password.cjs')], {
  stdio: ['inherit', fd, 'inherit'],
});
fs.closeSync(fd);
if (result.status !== 0 || fs.statSync(`${hashPath}.tmp`).size === 0) {
  fs.rmSync(`${hashPath}.tmp`, { force: true });
  console.error('Admin password not set. The other secrets were created: rerun only the password step with');
  console.error('  node scripts/hash-admin-password.cjs > secrets/admin_password_hash && chmod 600 secrets/admin_password_hash');
  process.exit(1);
}
fs.renameSync(`${hashPath}.tmp`, hashPath);

console.log(`Secrets created in secrets/ for database "${dbName}". Set MONGODB_DB=${dbName} in .env.`);
console.log('Next: set ownership and permissions as described in docs/deployment.md.');

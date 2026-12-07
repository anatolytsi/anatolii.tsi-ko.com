const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, scryptSync } = require('node:crypto');
const { processEnv } = require('@next/env');

const root = path.resolve(__dirname, '..');
const envPath = path.join(root, '.env');
const secretDir = path.join(root, 'secrets');
const dryRun = process.argv.includes('--dry-run');
if (!fs.existsSync(envPath)) throw new Error('Expected the existing local .env file.');

const envContents = fs.readFileSync(envPath, 'utf8');
for (const key of ['USER_USERNAME', 'MONGODB_URI', 'MONGODB_DB']) delete process.env[key];
const processed = processEnv([{ path: '.env', contents: envContents }], root, { error() {}, warn() {} }, true);
// @next/env 13 returned the env object; 15 returns [env, loaded].
const parsed = Array.isArray(processed) ? processed[0] : processed;
const required = ['USER_USERNAME', 'MONGODB_URI', 'MONGODB_DB'];
for (const key of required) {
  if (!parsed[key]) throw new Error(`Cannot migrate: ${key} is missing from .env.`);
}

if (fs.existsSync(secretDir) && fs.readdirSync(secretDir).length > 0) {
  throw new Error('Refusing to overwrite an existing secrets directory. This is a one-time migration; reconcile existing credentials manually before retrying.');
}
if (dryRun) {
  console.log('Dry run only: validated required .env keys and confirmed secrets/ has no files. No credentials or files were changed.');
  process.exit(0);
}

fs.mkdirSync(secretDir, { recursive: true, mode: 0o700 });
fs.chmodSync(secretDir, 0o700);
const writeSecret = (name, value) => {
  const target = path.join(secretDir, name);
  const temporary = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${value}\n`, { mode: 0o600, flag: 'wx' });
  fs.chmodSync(temporary, 0o600);
  fs.renameSync(temporary, target);
};

const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
const salt = randomBytes(16);
const n = 32768;
const r = 8;
const p = 1;
// Generate a replacement password in memory; do not print or store it in .env.
const newPassword = randomToken(32);
const newPasswordHash = scryptSync(newPassword, salt, 64, { N: n, r, p, maxmem: 128 * 1024 * 1024 });
const encodedHash = `scrypt$${n}$${r}$${p}$${salt.toString('hex')}$${newPasswordHash.toString('hex')}`;
writeSecret('auth_secret', randomToken(48));
writeSecret('admin_username', parsed.USER_USERNAME);
writeSecret('admin_password_hash', encodedHash);
writeSecret('admin_initial_password', newPassword);
writeSecret('local_mongodb_uri', parsed.MONGODB_URI);

const mongoRootUsername = `root_${randomToken(12)}`;
const mongoRootPassword = randomToken(48);
const mongoAppUsername = `app_${randomToken(12)}`;
const mongoAppPassword = randomToken(48);
writeSecret('mongo_root_username', mongoRootUsername);
writeSecret('mongo_root_password', mongoRootPassword);
writeSecret('mongo_app_username', mongoAppUsername);
writeSecret('mongo_app_password', mongoAppPassword);
const dbName = encodeURIComponent(parsed.MONGODB_DB);
const mongodbUri = `mongodb://${encodeURIComponent(mongoAppUsername)}:${encodeURIComponent(mongoAppPassword)}@mongo:27017/${dbName}?authSource=${dbName}`;
writeSecret('mongodb_uri', mongodbUri);

const removedKeys = new Set([
  'AUTH_SECRET', 'USER_USERNAME', 'USER_PASSWORD', 'USER_PASSWORD_HASH', 'MONGODB_URI',
  'AUTH_SECRET_FILE', 'USER_USERNAME_FILE', 'USER_PASSWORD_HASH_FILE', 'MONGODB_URI_FILE',
  'LOCAL_MONGODB_URI_FILE', 'MONGO_ROOT_USERNAME_FILE', 'MONGO_ROOT_PASSWORD_FILE',
  'MONGO_APP_USERNAME_FILE', 'MONGO_APP_PASSWORD_FILE',
]);
const lines = envContents.split(/\r?\n/);
const kept = [];
let skipQuotedSecret = null;
for (const line of lines) {
  if (skipQuotedSecret) {
    if (line.includes(skipQuotedSecret)) skipQuotedSecret = null;
    continue;
  }
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
  if (!match || !removedKeys.has(match[1])) {
    kept.push(line);
    continue;
  }
  const value = match[2].trim();
  const quote = value[0];
  if ((quote === '"' || quote === "'") && !value.slice(1).includes(quote)) skipQuotedSecret = quote;
}
kept.push(
  'AUTH_SECRET_FILE=./secrets/auth_secret',
  'USER_USERNAME_FILE=./secrets/admin_username',
  'USER_PASSWORD_HASH_FILE=./secrets/admin_password_hash',
  'MONGODB_URI_FILE=./secrets/mongodb_uri',
  'LOCAL_MONGODB_URI_FILE=./secrets/local_mongodb_uri',
  'MONGO_ROOT_USERNAME_FILE=./secrets/mongo_root_username',
  'MONGO_ROOT_PASSWORD_FILE=./secrets/mongo_root_password',
  'MONGO_APP_USERNAME_FILE=./secrets/mongo_app_username',
  'MONGO_APP_PASSWORD_FILE=./secrets/mongo_app_password',
);
const envTemp = `${envPath}.${process.pid}.tmp`;
fs.writeFileSync(envTemp, `${kept.join('\n').replace(/\n+$/, '')}\n`, { mode: 0o600, flag: 'wx' });
fs.chmodSync(envTemp, 0o600);
fs.renameSync(envTemp, envPath);

console.log('Secrets migrated. The previous admin password was rotated; its new value is in secrets/admin_initial_password (mode 0600).');
console.log('Move that value into a password manager, then delete secrets/admin_initial_password.');
console.log('MongoDB Compose authentication is configured; existing data volumes need the one-time user bootstrap documented in docs/security-hardening.md before starting the app.');

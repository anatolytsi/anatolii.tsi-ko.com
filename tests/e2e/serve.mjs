// End-to-end server: seeds SAMPLE data into a separate database, writes throw-away secret files (0600, as
// src/lib/runtime-secrets.ts requires in production) and starts the standalone build (`npm run build` first).
// Used by playwright.config.ts; never touches real data or secrets.
//
// Env: E2E_MONGO_URI (default mongodb://127.0.0.1:27017), E2E_PORT (3100), E2E_DB (resume_e2e).
import { spawn } from 'node:child_process';
import sharp from 'sharp';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, scryptSync } from 'node:crypto';
import { MongoClient, ObjectId } from 'mongodb';
import { chromium } from '@playwright/test';

import { E2E } from './env.mjs';

// The database is dropped and reseeded: refuse any name that is not plainly a test database.
if (!/_e2e$/.test(E2E.db)) {
  console.error(`tests/e2e/serve.mjs: refusing to reseed "${E2E.db}"; E2E_DB must end in _e2e`);
  process.exit(1);
}

const root = process.cwd();
const standalone = join(root, '.next/standalone');
if (!existsSync(join(standalone, 'server.js'))) {
  console.error('tests/e2e/serve.mjs: run `npm run build` first');
  process.exit(1);
}
// The standalone output leaves static files and public/ to the deployment (the Dockerfile copies them too).
cpSync(join(root, '.next/static'), join(standalone, '.next/static'), { recursive: true });
cpSync(join(root, 'public'), join(standalone, 'public'), { recursive: true });

const dir = mkdtempSync(join(tmpdir(), 'e2e-'));
const secret = (name, value) => {
  const path = join(dir, name);
  writeFileSync(path, value, { mode: 0o600 });
  chmodSync(path, 0o600); // the mode option is masked by the umask
  return path;
};
// The format verifyPassword accepts (src/lib/auth-options.ts): scrypt$N$r$p$salt$hash, 64-byte hash.
const salt = randomBytes(16);
const hash = scryptSync(E2E.password, salt, 64, { N: 16384, r: 8, p: 1 });

const D = (y, m) => Date.UTC(y, m - 1, 1) - 3_600_000; // midnight on the 1st in Berlin (winter time), as stored
const id = () => new ObjectId();
const job1 = id();
const project1 = id();

const data = {
  personalInfo: [{
    fullName: 'Sample Person', title: 'Software Engineer', titleAt: 'Example Corp', address: 'Sample City',
    phone: '+00 000 0000', email: 'sample@example.invalid', summary: 'SAMPLE DATA for automated tests.',
    websites: { GitHub: 'https://github.com/example', LinkedIn: 'https://www.linkedin.com/in/example' },
    photoSrc: '/api/resume/file/media-1700000000000-123456789.jpeg',
  }],
  skills: [{ description: '**Languages** C, Python, TypeScript\n\n**Tools** Git, Docker' }],
  resumeSections: ['skills', 'jobExperience', 'education', 'internships', 'projects', 'publications', 'certifications', 'hobbies', 'languages']
    .map((name, i, all) => ({ name, order: all.length - i, isVisible: true })),
  jobExperience: [
    { _id: job1, title: 'Sample Engineer', place: 'Example Corp', placeLocation: 'Sample City', placeLink: 'https://example.com',
      startDate: D(2022, 3), endDate: 0, stack: 'C / Python', description: '- Built sample things\n- Tested them', isVisible: true },
    { title: 'Junior Sample Engineer', place: 'Example GmbH', startDate: D(2019, 1), endDate: D(2022, 2), stack: 'C',
      description: '- Earlier sample work', isVisible: true },
  ],
  education: [{ title: 'M.Sc. in Samples', place: 'Example University', startDate: D(2017, 10), endDate: D(2019, 9), grade: '1.3',
    description: '- Sample thesis work', isVisible: true }],
  internships: [],
  projects: [{ _id: project1, title: 'Sample Project', startDate: D(2021, 1), endDate: 0, stack: 'TypeScript',
    websites: [{ name: 'GitHub', link: 'https://github.com/example/sample' }], description: '- A sample project', isVisible: true }],
  publications: [{ title: 'A Sample Paper', conference: 'Sample Conference', date: D(2020, 6), isVisible: true }],
  certifications: [
    { title: 'Sample Certificate', issuer: 'Example Academy', date: D(2023, 10), isVisible: true },
    // Four from one issuer: enough for one paragraph on a full one-page CV.
    ...[1, 2, 3, 4].map((n) => ({ title: `Sample Course ${n}`, issuer: 'Example School', date: D(2021, n), isVisible: true })),
  ],
  languages: [{ title: 'English', level: 'C1', order: 2, isVisible: true }, { title: 'German', level: 'B2', order: 1, isVisible: true }],
  hobbies: [{ title: 'Sample hobby', order: 1, isVisible: true }],
  expPortfolios: [{ experience: String(project1), description: 'SAMPLE write-up of the sample project.\n\n- What was built' }],
};

const client = new MongoClient(E2E.mongoUri, { serverSelectionTimeoutMS: 5000 });
await client.connect();
const db = client.db(E2E.db);
await db.dropDatabase();
for (const [name, docs] of Object.entries(data)) if (docs.length) await db.collection(name).insertMany(docs);
await client.close();

const uploadRoot = mkdtempSync(join(tmpdir(), 'e2e-root-'));
for (const area of ['resume', 'portfolio']) mkdirSync(join(uploadRoot, 'uploads/image', area), { recursive: true });
// The seeded CV photo: a plain white square with a grey disc, like a studio portrait on white.
await sharp({ create: { width: 480, height: 480, channels: 3, background: '#ffffff' } })
  .composite([{ input: Buffer.from('<svg width="480" height="480"><circle cx="240" cy="200" r="110" fill="#888"/></svg>') }])
  .jpeg().toFile(join(uploadRoot, 'uploads/image/resume/media-1700000000000-123456789.jpeg'));

const env = {
  ...process.env,
  NODE_ENV: 'production',
  PORT: String(E2E.port),
  HOSTNAME: '127.0.0.1',
  NEXTAUTH_URL: E2E.baseURL, // must equal the browser origin: admin writes check it (src/lib/admin-auth.ts)
  MONGODB_DB: E2E.db,
  MONGODB_URI_FILE: secret('uri', E2E.mongoUri),
  AUTH_SECRET_FILE: secret('auth', randomBytes(32).toString('base64')),
  USER_USERNAME_FILE: secret('user', E2E.username),
  USER_PASSWORD_HASH_FILE: secret('hash', `scrypt$16384$8$1$${salt.toString('hex')}$${hash.toString('hex')}`),
  USER_FULL_NAME: 'Sample Person',
  USER_EMAIL: 'sample@example.invalid',
  ROOT_DIR: uploadRoot,
  PUPPETEER_EXECUTABLE_PATH: process.env.PUPPETEER_EXECUTABLE_PATH || chromium.executablePath(),
  // GitHub's runners have no user namespaces for Chromium's sandbox; local runs keep it.
  ...(process.env.CI ? { CHROMIUM_NO_SANDBOX: '1' } : {}),
};
delete env.TRUSTED_PROXY_IPS; // the client IP is the socket's (one key per test run)

const server = spawn(process.execPath, [join(standalone, 'server.js')], { env, stdio: 'inherit' });
const stop = () => server.kill('SIGTERM');
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
server.on('exit', (code) => process.exit(code ?? 0));

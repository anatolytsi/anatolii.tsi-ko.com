// Finds uploaded images that no database record mentions any more, and optionally moves them aside.
//
//   node scripts/orphan-uploads.mjs           dry run: lists them, changes nothing
//   node scripts/orphan-uploads.mjs --move    moves them into <uploads>/quarantine/<date>/ (never deletes)
//
// Self-contained plain ESM: the production image has no TypeScript sources.

import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, mkdir, readdir, rename } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const QUARANTINE_DIR = 'quarantine';

// `media-<uuid>` (current) or `media-<timestamp>-<number>` (legacy). Everything after the stem (width tag,
// extension, variant suffix: see src/lib/image-variants.ts) belongs to the same upload. UUID is tried first, so a
// UUID that starts with digits is not mistaken for the legacy form.
const STEM_RE = /^media-(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\d+-\d+)(?![A-Za-z0-9])/i;
// Every start is tried on its own: a greedy token would lose the upload name in `new-media-media-<id>`.
const START_RE = /media-/gi;

/** An error whose message is safe to print. */
export class RefusalError extends Error {}

/** The upload a file name (or URL token) belongs to, or null when it is not an upload name. */
export const stemOf = (name) => STEM_RE.exec(name)?.[0].toLowerCase() ?? null;

/** Every upload stem mentioned anywhere in a text. */
export const stemsIn = (text) => {
  const stems = new Set();
  for (const { index } of text.matchAll(START_RE)) {
    const stem = stemOf(text.slice(index, index + 80));
    if (stem) stems.add(stem);
  }
  return stems;
};

export const isOldEnough = (mtimeMs, now) => now - mtimeMs > MIN_AGE_MS;

/** Why nothing may be touched, or null. `files` are all upload files, whatever their age. */
export const refusalReason = (files, referenced) =>
  files.length > 0 && !files.some((file) => referenced.has(file.stem))
    ? 'the database references none of the uploaded files (wrong database or upload folder?)'
    : null;

/** All upload files under the root, except the quarantine. Symlinks and unrecognised names are ignored. */
export const listUploads = async (root) => {
  const files = [];
  const walk = async (dir) => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!(dir === root && entry.name === QUARANTINE_DIR)) await walk(path);
        continue;
      }
      const stem = entry.isFile() ? stemOf(entry.name) : null;
      if (!stem) continue;
      const { size, mtimeMs } = await lstat(path);
      files.push({ path: relative(root, path), stem, size, mtimeMs });
    }
  };
  await walk(root);
  return files.sort((a, b) => a.path.localeCompare(b.path));
};

/** Stems mentioned in any document of any collection. Any read error propagates. */
export const collectReferences = async (db) => {
  const referenced = new Set();
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    if (name.startsWith('system.')) continue;
    try {
      for await (const document of db.collection(name).find({})) {
        for (const stem of stemsIn(JSON.stringify(document))) referenced.add(stem);
      }
    } catch (error) {
      throw new RefusalError(`could not read collection ${name} (${error?.name ?? 'Error'})`);
    }
  }
  return referenced;
};

const exists = (path) =>
  lstat(path).then(() => true, (error) => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });

/**
 * Lists (and with `move`, quarantines) the unreferenced uploads older than seven days. All reading finishes before
 * the first file is moved.
 *
 * @param {{ db: any, uploadRoot: string, move?: boolean, now?: number, log?: (line: string) => void }} options
 */
export const findOrphans = async ({ db, uploadRoot, move = false, now = Date.now(), log = console.log }) => {
  const root = resolve(uploadRoot);
  const files = await listUploads(root);
  const referenced = await collectReferences(db);
  const refusal = refusalReason(files, referenced);
  if (refusal) throw new RefusalError(refusal);

  const orphans = files.filter((file) => !referenced.has(file.stem) && isOldEnough(file.mtimeMs, now));
  const batch = join(root, QUARANTINE_DIR, new Date(now).toISOString().slice(0, 10));
  const moved = [];
  for (const file of orphans) {
    const days = Math.floor((now - file.mtimeMs) / (24 * 60 * 60 * 1000));
    log(`${file.path}  ${file.size} bytes  ${days} days old`);
    if (!move) continue;
    const target = join(batch, file.path);
    await mkdir(dirname(target), { recursive: true, mode: 0o750 });
    // rename would silently replace an earlier quarantined file.
    if (await exists(target)) {
      log(`  skipped: already present in the quarantine`);
      continue;
    }
    try {
      await rename(join(root, file.path), target);
    } catch (error) {
      throw new RefusalError(`could not move ${file.path} (${error.code}); ${moved.length} moved before it`);
    }
    moved.push(file.path);
    log(`  moved`);
  }
  const bytes = orphans.reduce((total, file) => total + file.size, 0);
  log(`${files.length} upload files, ${orphans.length} unreferenced (${bytes} bytes), ${moved.length} moved.` +
    (move || !orphans.length ? '' : ' Dry run: use --move to quarantine them.'));
  return { orphans, moved };
};

/** Same rules as src/lib/runtime-secrets.ts. */
export const readMongoUri = (/** @type {Record<string, string | undefined>} */ env = process.env) => {
  const filePath = env.MONGODB_URI_FILE;
  if (!filePath) {
    if (env.NODE_ENV !== 'production' && env.MONGODB_URI) return env.MONGODB_URI;
    throw new RefusalError('MONGODB_URI_FILE is not set');
  }
  const stat = lstatSync(filePath);
  if (!stat.isFile() || stat.size === 0 || stat.size > 16_384 || (stat.mode & 0o077) !== 0) {
    throw new RefusalError('invalid secret file for MONGODB_URI');
  }
  const value = readFileSync(filePath, 'utf8').replace(/[\r\n]+$/, '');
  if (!value) throw new RefusalError('empty secret file for MONGODB_URI');
  return value;
};

const main = async (args) => {
  if (args.some((arg) => arg !== '--move')) throw new RefusalError('usage: orphan-uploads.mjs [--move]');
  const { MongoClient } = createRequire(import.meta.url)('mongodb');
  const client = new MongoClient(readMongoUri(), { serverSelectionTimeoutMS: 5000, socketTimeoutMS: 20000 });
  try {
    await client.connect();
    await findOrphans({
      db: client.db(process.env.MONGODB_DB),
      uploadRoot: resolve(process.env.ROOT_DIR || process.cwd(), 'uploads'),
      move: args.includes('--move'),
    });
  } finally {
    await client.close();
  }
};

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    // Driver messages can quote the connection string: print only our own messages, otherwise the error type.
    const reason = error instanceof RefusalError ? error.message : `${error?.name ?? 'Error'} ${error?.code ?? ''}`.trim();
    console.error(`Stopped: ${reason}`);
    process.exitCode = 1;
  });
}

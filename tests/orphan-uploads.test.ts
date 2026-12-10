import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'fs';
import http from 'http';
import type { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import type { NextApiRequest, NextApiResponse } from 'next';
import { openPublicImage, readPublicImage } from '@/lib/image-files';
import { variantName, widthTaggedName } from '@/lib/image-variants';
import { servePublicImage } from '@/lib/serve-image';
import {
  findOrphans, isOldEnough, MIN_AGE_MS, readMongoUri, refusalReason, stemOf, stemsIn,
} from '../scripts/orphan-uploads.mjs';

const UUID = '3f2b8c1a-9d4e-4f6a-b1c2-0123456789ab';
const DIGIT_UUID = '12345678-1234-4123-8123-123456789012';
const OTHER = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const NOW = Date.parse('2026-05-20T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const original = (id: string) => widthTaggedName(`media-${id}.png`, 1200);
const variant = (id: string) => variantName(original(id), 400);

type Collections = Record<string, unknown[] | (() => AsyncIterable<unknown>)>;
const fakeDb = (collections: Collections) => ({
  listCollections: () => ({ toArray: async () => Object.keys(collections).map((name) => ({ name })) }),
  collection: (name: string) => ({
    find: () => {
      const source = collections[name];
      return typeof source === 'function' ? source() : (async function* () { yield* source; })();
    },
  }),
});

let root: string;
let uploads: string;
const previousRoot = process.env.ROOT_DIR;

const put = (path: string, ageDays = 30, content: Buffer = PNG) => {
  const full = join(uploads, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  const time = new Date(NOW - ageDays * DAY);
  utimesSync(full, time, time);
};
const has = (path: string) => existsSync(join(uploads, path));
const run = (db: ReturnType<typeof fakeDb>, move = true) => {
  const lines: string[] = [];
  return findOrphans({ db, uploadRoot: uploads, move, now: NOW, log: (line: string) => lines.push(line) })
    .then((result) => ({ ...result, lines }));
};
const referencing = (...ids: string[]) =>
  fakeDb({ projects: ids.map((id) => ({ image: `/api/portfolio/file/${original(id)}` })) });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'orphan-uploads-'));
  uploads = join(root, 'uploads');
  mkdirSync(uploads);
  process.env.ROOT_DIR = root;
});

afterEach(() => {
  if (previousRoot === undefined) delete process.env.ROOT_DIR; else process.env.ROOT_DIR = previousRoot;
  rmSync(root, { recursive: true, force: true });
});

describe('stems and rules', () => {
  it('extracts one stem from every stored form of an upload', () => {
    for (const id of [UUID, DIGIT_UUID, '1699999999999-123456789']) {
      for (const name of [`media-${id}.png`, original(id), variant(id), `media-${id}.png.normalized`]) {
        expect(stemOf(name)).toBe(`media-${id}`);
      }
    }
    for (const name of ['photo.jpg', '.gitignore', 'media-kit.png', 'x-media-1-2.jpg', 'media-1-2abc.jpg']) {
      expect(stemOf(name)).toBeNull();
    }
  });

  it('finds a stem that follows another "media-" in the same run', () => {
    expect([...stemsIn('new-media-media-1699999999999-123456789-1200w.png')]).toEqual(['media-1699999999999-123456789']);
  });

  it('finds stems in Markdown and JSON text', () => {
    const text = JSON.stringify({
      body: `![a](/api/portfolio/file/${variant(UUID)}) and <media-1699999999999-5.png>`,
    });
    expect(stemsIn(text)).toEqual(new Set([`media-${UUID}`, 'media-1699999999999-5']));
  });

  it('keeps files up to seven days old', () => {
    expect(isOldEnough(NOW - MIN_AGE_MS, NOW)).toBe(false);
    expect(isOldEnough(NOW - MIN_AGE_MS - 1, NOW)).toBe(true);
  });

  it('refuses when no file is referenced, but not when there are no files', () => {
    expect(refusalReason([{ stem: 'media-1-2' }], new Set(['media-3-4']))).toMatch(/none/);
    expect(refusalReason([{ stem: 'media-1-2' }], new Set(['media-1-2']))).toBeNull();
    expect(refusalReason([], new Set())).toBeNull();
  });
});

describe('findOrphans', () => {
  beforeEach(() => {
    put(`image/portfolio/${original(UUID)}`);
    put(`image/portfolio/${variant(UUID)}`);
    put(`image/portfolio/${original(OTHER)}`);
    put(`image/portfolio/${variant(OTHER)}`);
    put('image/resume/media-1699999999999-42.jpg', 8);
    put(`image/resume/media-${DIGIT_UUID}.png`, 2);
    put('image/resume/keep-me.png');
    put('image/resume/.gitignore');
  });
  const orphanPaths = [
    `image/portfolio/${original(OTHER)}`,
    `image/portfolio/${variant(OTHER)}`,
    'image/resume/media-1699999999999-42.jpg',
  ];

  it('is a dry run by default: reports size and age, changes nothing', async () => {
    const before = readdirSync(uploads, { recursive: true }).sort();
    const lines: string[] = [];
    const { orphans, moved } = await findOrphans(
      { db: referencing(UUID), uploadRoot: uploads, now: NOW, log: (line: string) => lines.push(line) });
    expect(orphans.map((file) => file.path)).toEqual(orphanPaths);
    expect(moved).toEqual([]);
    expect(lines).toContain('image/resume/media-1699999999999-42.jpg  8 bytes  8 days old');
    expect(readdirSync(uploads, { recursive: true }).sort()).toEqual(before);
  });

  it('moves only old unreferenced uploads into the dated quarantine, keeping all variants of a referenced one', async () => {
    // Only a variant is mentioned: the original must stay too.
    const db = fakeDb({ notes: [], pages: [{ body: `![x](/api/portfolio/file/${variant(UUID)})` }] });
    const { moved } = await run(db);
    expect(moved).toEqual(orphanPaths);
    for (const path of orphanPaths) {
      expect(has(path)).toBe(false);
      expect(has(`quarantine/2026-05-20/${path}`)).toBe(true);
    }
    for (const path of [original(UUID), variant(UUID)]) expect(has(`image/portfolio/${path}`)).toBe(true);
    expect(has(`image/resume/media-${DIGIT_UUID}.png`)).toBe(true);
    expect(has('image/resume/keep-me.png')).toBe(true);
    // A second run does not look inside the quarantine.
    expect((await run(db)).orphans).toEqual([]);
  });

  it('never overwrites a quarantined file', async () => {
    put('quarantine/2026-05-20/image/resume/media-1699999999999-42.jpg', 30, Buffer.from('earlier'));
    const { moved } = await run(referencing(UUID));
    expect(moved).not.toContain('image/resume/media-1699999999999-42.jpg');
    expect(has('image/resume/media-1699999999999-42.jpg')).toBe(true);
  });

  it('does not follow or move symlinks', async () => {
    const outside = join(root, 'outside');
    mkdirSync(outside);
    writeFileSync(join(outside, 'media-1-2.png'), PNG);
    utimesSync(join(outside, 'media-1-2.png'), new Date(0), new Date(0));
    symlinkSync(outside, join(uploads, 'image', 'linked'));
    symlinkSync(join(outside, 'media-1-2.png'), join(uploads, 'image', 'media-3-4.png'));
    const { orphans } = await run(referencing(UUID));
    expect(orphans.map((file) => file.path)).toEqual(orphanPaths);
    expect(existsSync(join(outside, 'media-1-2.png'))).toBe(true);
  });

  const failing: [string, Collections][] = [
    ['no document references any file', { projects: [{ title: 'x' }] }],
    ['the database is empty', {}],
    ['a collection fails part-way through', {
      projects: [{ image: original(UUID) }],
      skills: () => (async function* () { yield {}; throw new Error('mongodb://user:pw@host'); })(),
    }],
    ['a collection cannot be queried', {
      projects: [{ image: original(UUID) }],
      skills: () => { throw new Error('not authorized'); },
    }],
  ];
  it.each(failing)('moves nothing when %s', async (_label, collections) => {
    const before = readdirSync(uploads, { recursive: true }).sort();
    await expect(run(fakeDb(collections))).rejects.toThrow(/none of the uploaded files|could not read collection skills/);
    expect(readdirSync(uploads, { recursive: true }).sort()).toEqual(before);
  });

  it('leaves nothing in the quarantine reachable through the image routes', async () => {
    const name = original(OTHER);
    expect(await readPublicImage(name, '/image/portfolio')).not.toBeNull();
    await run(referencing(UUID));
    const quarantined = `quarantine/2026-05-20/image/portfolio/${name}`;
    expect(has(quarantined)).toBe(true);

    const server = http.createServer((req, res) => {
      const slug = decodeURIComponent((req.url || '').slice(1));
      const nextRes = Object.assign(res, { status(code: number) { res.statusCode = code; return nextRes; } });
      void servePublicImage(Object.assign(req, { query: { slug: slug.split('/') } }) as unknown as NextApiRequest,
        nextRes as unknown as NextApiResponse, '/image/portfolio', 'no-store');
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;
    try {
      for (const slug of [name, `../../${quarantined}`, `..\\..\\${quarantined.replaceAll('/', '\\')}`]) {
        const response = await fetch(`http://127.0.0.1:${port}/${encodeURIComponent(slug)}`);
        expect(response.status, slug).toBe(404);
        expect(await openPublicImage(slug, '/image/portfolio'), slug).toBeNull();
        expect(await readPublicImage(slug, '/image/portfolio'), slug).toBeNull();
      }
    } finally {
      await new Promise((done) => server.close(done));
    }
  });
});

describe('command line', () => {
  const script = join(__dirname, '..', 'scripts', 'orphan-uploads.mjs');
  const secretFile = (value: string, mode = 0o400) => {
    const path = join(root, 'uri');
    writeFileSync(path, value);
    chmodSync(path, mode);
    return path;
  };

  it('reads the URI only from a private secret file in production', () => {
    expect(readMongoUri({ MONGODB_URI_FILE: secretFile('mongodb://x\n') })).toBe('mongodb://x');
    rmSync(join(root, 'uri'));
    expect(() => readMongoUri({ MONGODB_URI_FILE: secretFile('mongodb://x', 0o444) })).toThrow(/invalid secret/);
    expect(() => readMongoUri({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://x' })).toThrow(/not set/);
  });

  it('exits non-zero, moves nothing and prints no secret when the database is unreachable', () => {
    put('image/resume/media-1-2.png');
    // Port 1 is never a database.
    const result = spawnSync(process.execPath, [script, '--move'], {
      cwd: root,
      env: { ...process.env, ROOT_DIR: root, MONGODB_URI_FILE: secretFile('mongodb://user:hunter2@127.0.0.1:1/x') },
      encoding: 'utf8',
      timeout: 20_000,
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/^Stopped: Mongo\w*Error/);
    expect(result.stdout + result.stderr).not.toContain('hunter2');
    expect(has('image/resume/media-1-2.png')).toBe(true);
  }, 30_000);

  it('rejects unknown arguments', () => {
    const result = spawnSync(process.execPath, [script, '--delete'], { cwd: root, encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('usage:');
  });
});

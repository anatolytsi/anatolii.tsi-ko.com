import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import sharp from 'sharp';

let root: string;
let png: Buffer;
const previousRoot = process.env.ROOT_DIR;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'image-files-'));
  process.env.ROOT_DIR = root;
  const dir = join(root, 'uploads', 'image', 'test');
  mkdirSync(dir, { recursive: true });
  png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#fff' } }).png().toBuffer();
  writeFileSync(join(dir, 'ok.png'), png);
  writeFileSync(join(dir, 'x.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  writeFileSync(join(root, 'secret.png'), png);
  symlinkSync(join(root, 'secret.png'), join(dir, 'link.png'));
});

afterAll(() => {
  if (previousRoot === undefined) delete process.env.ROOT_DIR; else process.env.ROOT_DIR = previousRoot;
  rmSync(root, { recursive: true, force: true });
});

describe('readPublicImage', () => {
  it('accepts a real PNG', async () => {
    const { readPublicImage } = await import('@/lib/image-files');
    const image = await readPublicImage('ok.png', '/image/test');
    expect(image?.mime).toBe('image/png');
    expect(image?.bytes.equals(png)).toBe(true);
  });
  it.each(['../x.png', '../../../secret.png', '../../secret.png', 'a/b.png', 'x.svg', 'link.png'])('rejects %s', async (name) => {
    const { readPublicImage } = await import('@/lib/image-files');
    expect(await readPublicImage(name, '/image/test')).toBeNull();
  });
});

describe('openPublicImage', () => {
  it('streams a valid PNG in full', async () => {
    const { openPublicImage } = await import('@/lib/image-files');
    const image = await openPublicImage('ok.png', '/image/test');
    expect(image?.mime).toBe('image/png');
    expect(image?.size).toBe(png.length);
    const chunks: Buffer[] = [];
    for await (const chunk of image!.stream) chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).equals(png)).toBe(true);
  });
  it.each(['x.svg', 'link.png', '../../../secret.png'])('rejects %s', async (name) => {
    const { openPublicImage } = await import('@/lib/image-files');
    expect(await openPublicImage(name, '/image/test')).toBeNull();
  });
});

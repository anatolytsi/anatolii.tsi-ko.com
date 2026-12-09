import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { renderToStaticMarkup } from 'react-dom/server';
import type { File } from 'formidable';
import { imageSrcSet, parseVariantName, sourceWidth } from '@/lib/image-variants';
import { verifyUploadedImages } from '@/lib/uploaded-image';
import { SafeMarkdown } from '@/components/common/SafeMarkdown';
import { inlineImages } from '@/lib/puppeteerHelper';

let root: string;
const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#3a7' } });
const widthOf = async (file: string) => (await sharp(file).metadata()).width;

const upload = async (dir: string, name: string, bytes: Buffer, variants = true) => {
  await mkdir(dir, { recursive: true });
  const file = { filepath: path.join(dir, name) } as File;
  await writeFile(file.filepath, bytes);
  await verifyUploadedImages(file, { variants });
  return { stored: path.basename(file.filepath), names: (await readdir(dir)).sort() };
};

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'image-variants-'));
});
afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('imageSrcSet', () => {
  it('lists only variants narrower than the tagged width, then the original at its true width', () => {
    expect(imageSrcSet('/api/portfolio/file/media-a-900w.jpg')).toBe(
      '/api/portfolio/file/media-a-900w.jpg.w200.webp 200w, /api/portfolio/file/media-a-900w.jpg.w400.webp 400w, ' +
      '/api/portfolio/file/media-a-900w.jpg.w800.webp 800w, /api/portfolio/file/media-a-900w.jpg 900w');
    expect(imageSrcSet('/api/resume/file/media-b-400w.png')).toBe(
      '/api/resume/file/media-b-400w.png.w200.webp 200w, /api/resume/file/media-b-400w.png 400w');
  });
  it.each([
    '/api/portfolio/file/media-a.jpg', '/api/portfolio/file/media-a-150w.jpg', '/api/portfolio/file/media-a-900w.gif',
    '/api/portfolio/file/media-a-900w.jpg.w400.webp', 'https://x.test/a-900w.jpg', 'blob:http://localhost/1',
    '/api/pagePreviews/a-900w.png', '/api/portfolio/file/a..b-900w.jpg', undefined,
  ])('gives none for %j', (src) => {
    expect(imageSrcSet(src)).toBeUndefined();
  });
  it('tells originals and variants apart', () => {
    expect(sourceWidth('media-a-900w.webp')).toBe(900);
    expect(sourceWidth('media-a-900w.jpg.w400.webp')).toBeNull();
    expect(parseVariantName('media-a-900w.jpg.w400.webp')).toEqual({ original: 'media-a-900w.jpg', width: 400 });
    expect(parseVariantName('media-a-900w.jpg.w401.webp')).toBeNull();
  });
});

describe('verifyUploadedImages with variants', () => {
  it('stores a width-tagged original and WebP variants narrower than it', async () => {
    const dir = path.join(root, 'jpeg');
    const { stored, names } = await upload(dir, 'media-v.jpg', await solid(900, 300).jpeg().toBuffer());
    expect(stored).toBe('media-v-900w.jpg');
    expect(names).toEqual(['media-v-900w.jpg', 'media-v-900w.jpg.w200.webp', 'media-v-900w.jpg.w400.webp',
      'media-v-900w.jpg.w800.webp']);
    for (const width of [200, 400, 800]) {
      const variant = path.join(dir, `media-v-900w.jpg.w${width}.webp`);
      expect(await widthOf(variant)).toBe(width);
      expect((await sharp(variant).metadata()).format).toBe('webp');
    }
  });
  it('tags the width after EXIF rotation', async () => {
    const { stored } = await upload(path.join(root, 'rotated'), 'media-r.jpg',
      await solid(600, 300).jpeg().withMetadata({ orientation: 6 }).toBuffer());
    expect(stored).toBe('media-r-300w.jpg');
  });
  it('keeps GIFs, animated images and uploads without the option as they were', async () => {
    const gif = await upload(path.join(root, 'gif'), 'media-g.gif', await solid(500, 20).gif().toBuffer());
    expect(gif.names).toEqual(['media-g.gif']);

    const frame = (background: string) => sharp({ create: { width: 500, height: 20, channels: 3, background } }).png().toBuffer();
    const animatedBytes = await sharp([await frame('#000'), await frame('#fff')], { join: { animated: true } }).webp().toBuffer();
    const animated = await upload(path.join(root, 'animated'), 'media-a.webp', animatedBytes);
    expect(animated.names).toEqual(['media-a.webp']);

    const plain = await upload(path.join(root, 'plain'), 'media-p.jpg', await solid(900, 300).jpeg().toBuffer(), false);
    expect(plain.names).toEqual(['media-p.jpg']);
  });
});

describe('rendering', () => {
  it('adds srcset and sizes to width-tagged markdown images only', () => {
    const html = renderToStaticMarkup(SafeMarkdown({
      children: '![a](/api/portfolio/file/media-a-900w.jpg) ![o](/api/portfolio/file/media-o.jpg)',
    }));
    expect(html).toContain('<img src="/api/portfolio/file/media-a-900w.jpg" srcSet="/api/portfolio/file/media-a-900w.jpg.w200.webp 200w');
    expect(html).toContain(' sizes="(max-width: 960px) 100vw, 960px"');
    expect(html).toContain('<img src="/api/portfolio/file/media-o.jpg" alt="o"/>');
  });
  it('leaves out of the exported HTML an image it cannot inline (no broken-image box, no srcset)', async () => {
    const html = renderToStaticMarkup(SafeMarkdown({ children: 'before ![a](/api/portfolio/file/media-a-900w.jpg) after' }));
    const out = await inlineImages(html, '/api/portfolio/file', '/image/portfolio');
    expect(out).not.toMatch(/<img|srcset|sizes=/i);
    expect(out).toContain('before');
    expect(out).toContain('after');
  });
});

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { mkdtemp, mkdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import type { NextApiRequest, NextApiResponse } from 'next';

// next/head renders nothing outside Next; pass its children through to inspect the tags.
vi.mock('next/head', () => ({ default: ({ children }: { children: ReactNode }) => children }));

import { SeoHead } from '@/components/common/SeoHead';
import { ogJpeg, ogPreview } from '@/lib/og-image';
import robots from '@/pages/api/robots';
import handler from '@/pages/api/resume/og/[...slug]';
import * as helper from '@/lib/puppeteerHelper';

let root: string;
let server: http.Server;
let base: string;

const image = (width: number, height: number, channels: 3 | 4 = 3) =>
  sharp({ create: { width, height, channels, background: { r: 10, g: 20, b: 30, alpha: 0.5 } } });

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'og-image-'));
  process.env.ROOT_DIR = root;
  const dir = path.join(root, 'uploads', 'image', 'resume');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'large.jpg'), await image(3000, 2000).jpeg().toBuffer());
  await writeFile(path.join(dir, 'small.png'), await image(300, 200, 4).png().toBuffer());
  // Stored 2000x1000 with EXIF orientation 6: upright it is 1000x2000.
  await writeFile(path.join(dir, 'turned.jpg'), await image(2000, 1000).withMetadata({ orientation: 6 }).jpeg().toBuffer());
  await writeFile(path.join(dir, 'broken.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0x00]));
  for (let i = 0; i < 10; i++) await writeFile(path.join(dir, `n${i}.png`), await image(10, 10).png().toBuffer());
  server = http.createServer((req, res) => {
    const slug = decodeURIComponent((req.url || '').split('/').pop() || '');
    const nextReq = Object.assign(req, { query: { slug: [slug] } }) as unknown as NextApiRequest;
    const nextRes = Object.assign(res, {
      status(code: number) { res.statusCode = code; return nextRes; },
      json(body: unknown) { res.end(JSON.stringify(body)); return nextRes; },
    }) as unknown as NextApiResponse;
    void handler(nextReq, nextRes);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(root, { recursive: true, force: true });
});

const get = async (name: string) => {
  const res = await fetch(`${base}/${name}`);
  const body = Buffer.from(await res.arrayBuffer());
  return { res, body };
};

describe('/api/resume/og', () => {
  it.each([
    ['large.jpg', 1200, 800],
    ['small.png', 300, 200],
    ['turned.jpg', 1000, 2000],
  ])('serves %s as an upright JPEG at most 1200 px wide', async (name, width, height) => {
    const { res, body } = await get(name);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Number(res.headers.get('content-length'))).toBe(body.length);
    const meta = await sharp(body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', width, height]);
  });

  it('answers 404 for unsafe, unsupported, missing and undecodable names', async () => {
    for (const name of [encodeURIComponent('..%2Fx.jpg'), 'x.svg', 'missing.jpg', 'broken.jpg']) {
      const { res } = await get(name);
      expect(res.status, name).toBe(404);
      expect(res.headers.get('cache-control')).toBeNull();
    }
  });

  it('answers HEAD like GET without a body, and refuses other methods', async () => {
    const { body } = await get('large.jpg');
    const head = await fetch(`${base}/large.jpg`, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.headers.get('content-type')).toBe('image/jpeg');
    expect(Number(head.headers.get('content-length'))).toBe(body.length);
    expect((await head.arrayBuffer()).byteLength).toBe(0);
    const post = await fetch(`${base}/large.jpg`, { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET, HEAD');
  });

  it('keeps at most 8 previews in memory', async () => {
    const first = await ogJpeg('n0.png');
    expect(await ogJpeg('n0.png')).toBe(first);
    for (let i = 1; i < 10; i++) await ogJpeg(`n${i}.png`);
    expect(await ogJpeg('n0.png')).not.toBe(first);
  });

  it('keeps real previews while unknown and broken names are requested', async () => {
    const kept = await ogJpeg('large.jpg');
    for (let i = 0; i < 20; i++) await ogJpeg(`absent${i}.jpg`);
    await ogJpeg('broken.jpg');
    expect(await ogJpeg('large.jpg')).toBe(kept);
  });

  it('resizes one image at a time and shares requests for the same one', async () => {
    let running = 0;
    let peak = 0;
    let calls = 0;
    const real = helper.resizeToWidth;
    const spy = vi.spyOn(helper, 'resizeToWidth').mockImplementation((bytes, width) => {
      calls++;
      peak = Math.max(peak, ++running);
      const pipeline = real(bytes, width);
      const done = pipeline.toBuffer.bind(pipeline);
      pipeline.flatten = () => pipeline;
      pipeline.jpeg = () => pipeline;
      pipeline.toBuffer = (async (options: any) => {
        try { return await done(options); } finally { running--; }
      }) as any;
      return pipeline;
    });
    await Promise.all(['turned.jpg', 'turned.jpg', 'small.png', 'n1.png', 'n2.png'].map(ogJpeg));
    spy.mockRestore();
    expect([calls, peak]).toEqual([4, 1]);
  });
});

describe('link-preview tags', () => {
  const tags = async (photo: string) => renderToStaticMarkup(createElement(SeoHead, {
    title: 't', description: 'd', path: '/', site: 'https://example.test', image: photo,
    preview: await ogPreview(photo),
  }));

  it('points an uploaded photo at its preview, with the served type and size', async () => {
    const html = await tags('/api/resume/file/large.jpg');
    expect(html).toContain('property="og:image" content="https://example.test/api/resume/og/large.jpg"');
    expect(html).toContain('property="og:image:type" content="image/jpeg"');
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain('property="og:image:height" content="800"');
  });

  it('keeps other sources as they are, without type or size', async () => {
    for (const photo of ['/avatar.jpg', '/api/resume/file/missing.jpg']) {
      const html = await tags(photo);
      expect(html).toContain(`property="og:image" content="https://example.test${photo}"`);
      expect(html).not.toContain('og:image:type');
      expect(html).not.toContain('og:image:width');
    }
  });

  it('does not resize again for a page after other images evict the preview', async () => {
    await ogPreview('/api/resume/file/large.jpg');
    for (let i = 0; i < 10; i++) await ogJpeg(`n${i}.png`);
    const spy = vi.spyOn(helper, 'resizeToWidth');
    expect(await ogPreview('/api/resume/file/large.jpg')).toMatchObject({ width: 1200, height: 800 });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('is allowed by robots.txt', () => {
    let body = '';
    const res = { writableEnded: false, status() { return res; }, setHeader() {}, end(text: string) { body = text; res.writableEnded = true; } };
    void robots({ method: 'GET' } as NextApiRequest, res as unknown as NextApiResponse);
    expect(body).toContain('Allow: /api/resume/og/\n');
  });
});

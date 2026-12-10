import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { mkdtemp, mkdir, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import type { NextApiRequest, NextApiResponse } from 'next';
import type { Readable } from 'stream';

const opened: Readable[] = [];
vi.mock('@/lib/image-files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/image-files')>();
  return {
    ...actual,
    openPublicImage: async (...args: Parameters<typeof actual.openPublicImage>) => {
      const image = await actual.openPublicImage(...args);
      if (image) opened.push(image.stream);
      return image;
    },
  };
});

import { servePublicImage } from '@/lib/serve-image';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
let root: string;
let server: http.Server;
let port: number;

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'serve-image-'));
  process.env.ROOT_DIR = root;
  await mkdir(path.join(root, 'uploads', 'image', 'test'), { recursive: true });
  // 8 MiB "PNG": only the signature is checked when serving.
  await writeFile(path.join(root, 'uploads', 'image', 'test', 'big.png'),
    Buffer.concat([PNG_HEADER, Buffer.alloc(8 * 1024 * 1024)]));
  server = http.createServer((req, res) => {
    const slug = decodeURIComponent((req.url || '').split('/').pop() || '');
    const nextReq = Object.assign(req, { query: { slug: [slug] } }) as unknown as NextApiRequest;
    const nextRes = Object.assign(res, {
      status(code: number) { res.statusCode = code; return nextRes; },
    }) as unknown as NextApiResponse;
    void servePublicImage(nextReq, nextRes, '/image/test', 'public, max-age=31536000, immutable');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await rm(root, { recursive: true, force: true });
});

describe('servePublicImage', () => {
  it('serves the full file with a matching Content-Length', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/big.png`);
    const body = Buffer.from(await res.arrayBuffer());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(Number(res.headers.get('content-length'))).toBe(body.length);
    expect(body.length).toBe(8 * 1024 * 1024 + 8);
  });

  it('closes the file stream when the client disconnects mid-transfer', async () => {
    opened.length = 0;
    await new Promise<void>((resolve) => {
      const req = http.get({ host: '127.0.0.1', port, path: '/big.png' }, (res) => {
        res.once('data', () => { req.destroy(); resolve(); });
      });
      req.on('error', () => undefined);
    });
    expect(opened).toHaveLength(1);
    const stream = opened[0];
    await vi.waitFor(() => expect(stream.destroyed).toBe(true), { timeout: 2000 });
  });

  it('rejects unsafe names and svg without opening files', async () => {
    opened.length = 0;
    expect((await fetch(`http://127.0.0.1:${port}/${encodeURIComponent('..%2Fx.png')}`)).status).toBe(404);
    expect((await fetch(`http://127.0.0.1:${port}/x.svg`)).status).toBe(404);
    expect(opened).toHaveLength(0);
  });

  it('sends the long immutable cache header', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/big.png`);
    await res.arrayBuffer();
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('answers HEAD like GET without a body, and still refuses other methods', async () => {
    const head = await fetch(`http://127.0.0.1:${port}/big.png`, { method: 'HEAD' });
    expect(head.status).toBe(200);
    expect(head.headers.get('content-type')).toBe('image/png');
    expect(Number(head.headers.get('content-length'))).toBe(8 * 1024 * 1024 + 8);
    expect(head.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect((await head.arrayBuffer()).byteLength).toBe(0);
    const post = await fetch(`http://127.0.0.1:${port}/big.png`, { method: 'POST' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET, HEAD');
  });
});

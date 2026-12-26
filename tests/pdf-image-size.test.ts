import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CvSheet } from '@/components/cv/CvSheet';
import { inlineImages } from '@/lib/puppeteerHelper';

let root: string;
const oldRoot = process.env.ROOT_DIR;
const jpeg = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#3a7' } }).jpeg().toBuffer();
const dataOf = (html: string) => {
  const m = /src="data:([^;]+);base64,([^"]+)"/.exec(html)!;
  return { mime: m[1], bytes: Buffer.from(m[2], 'base64') };
};

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'pdf-image-'));
  process.env.ROOT_DIR = root;
  await mkdir(path.join(root, 'uploads', 'image', 'x'), { recursive: true });
});
afterAll(async () => {
  if (oldRoot === undefined) delete process.env.ROOT_DIR; else process.env.ROOT_DIR = oldRoot;
  await rm(root, { recursive: true, force: true });
});

describe('inlineImages size', () => {
  const run = async (name: string, bytes: Buffer) => {
    await writeFile(path.join(root, 'uploads', 'image', 'x', name), bytes);
    return inlineImages(`<img src="/f/${name}" alt="a">`, '/f', '/image/x');
  };

  it('shrinks a wide JPEG to 640 px', async () => {
    const original = await jpeg(2000, 1500);
    const { mime, bytes } = dataOf(await run('media-big.jpg', original));
    expect(mime).toBe('image/jpeg');
    expect((await sharp(bytes).metadata()).width).toBe(640);
  });

  it('inlines a small image unchanged', async () => {
    const original = await jpeg(300, 200);
    const { bytes } = dataOf(await run('media-small.jpg', original));
    expect(bytes.equals(original)).toBe(true);
  });

  it('keeps alpha as PNG', async () => {
    const png = await sharp({ create: { width: 1000, height: 800, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0.5 } } }).png().toBuffer();
    const { mime, bytes } = dataOf(await run('media-alpha.png', png));
    expect(mime).toBe('image/png');
    expect((await sharp(bytes).metadata()).width).toBe(640);
  });
});

describe('certificates on the page and on paper', () => {
  const data: any = {
    personalInfo: { fullName: 'T', summary: '', address: '', email: 'a@example.invalid', phone: '', websites: {} },
    skills: { description: '' },
    resumeSections: [{ name: 'certifications', order: 9, isVisible: true }],
    certifications: [1, 2, 3, 4].map((i) => ({ _id: `c${i}`, title: `Course ${i}`, issuer: 'School', isVisible: true, date: Date.UTC(2020, i, 1) })),
    jobExperience: [], projects: [], education: [], internships: [], publications: [], hobbies: [], languages: [],
  };
  const html = (props: object) => renderToStaticMarkup(createElement(CvSheet, { data, now: Date.UTC(2026, 11, 9), ...props }));
  it('folds an issuer with many on the page', () => {
    expect(html({})).toMatch(/<details>[\s\S]*4 School certificates/);
  });
  it('lists every one in the PDFs, as normal rows with their issuer, without <details>', () => {
    for (const variant of ['full', 'onePage']) {
      const sheet = html({ variant, print: true });
      expect(sheet).not.toMatch(/<details|4 School/);
      expect(sheet.match(/Course \d/g)).toEqual(['Course 4', 'Course 3', 'Course 2', 'Course 1']);
      expect(sheet.match(/School/g)).toHaveLength(4);
    }
  });
  it('counts them when the one-page PDF is full, unless they are kept', () => {
    const counted = html({ variant: 'onePage', print: true, step: 1 });
    expect(counted).toContain('4 School certificates');
    expect(counted).not.toMatch(/<details|Course \d/);
    expect(html({ variant: 'onePage', print: true, step: 1, keepCertificates: true })).toContain('Course 1');
  });
});

describe('one-page certification line', () => {
  it('trims the issuer so no space precedes the comma', () => {
    const data: any = {
      personalInfo: { fullName: 'T', summary: '', address: '', email: 'a@example.invalid', phone: '', websites: {} },
      skills: { description: '' },
      resumeSections: [{ name: 'certifications', order: 9, isVisible: true }],
      certifications: [{ _id: 'c', title: 'Course', issuer: 'GeekBrains ', isVisible: true, date: Date.UTC(2020, 6, 1) }],
      jobExperience: [], projects: [], education: [], internships: [], publications: [], hobbies: [], languages: [],
    };
    const html = renderToStaticMarkup(createElement(CvSheet, { data, now: Date.UTC(2026, 11, 9), variant: 'onePage', print: true }));
    expect(html).toContain('GeekBrains</span>');
    expect(html).not.toMatch(/GeekBrains\s+<\/span>/);
  });
});

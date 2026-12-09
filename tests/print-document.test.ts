import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';

import { CvSheet } from '@/components/cv/CvSheet';
import { getContentGeneration, onContentChanged } from '@/lib/content-version';
import { fitOnePage, onePagePages, recordOnePageFit, resetOnePageFitForTests } from '@/lib/pdf-fit';
import { inlineFonts, pageCssFiles, printDocument } from '@/lib/print-document';
import { countPdfPages } from '@/lib/puppeteerHelper';

describe('pageCssFiles', () => {
  const manifest = { pages: {
    '/_app': ['static/chunks/main.js', 'static/css/app1.css'],
    '/resume': ['static/chunks/r.js', 'static/css/r-2.css', 'static/css/app1.css'],
  } };
  it('takes _app first, then the page, CSS only, without repeats', () => {
    expect(pageCssFiles('/resume', manifest)).toEqual(['static/css/app1.css', 'static/css/r-2.css']);
  });
  it('refuses paths outside static/css and a page without CSS', () => {
    expect(() => pageCssFiles('/resume', { pages: { '/resume': ['static/css/../../secrets.css'] } })).toThrow(/Unexpected CSS path/);
    expect(() => pageCssFiles('/portfolio', { pages: {} })).toThrow(/No built CSS/);
  });
});

describe('inlineFonts', () => {
  const font = (name: string) => Buffer.from(`font:${name}`);
  it('inlines the bundled Carlito files as data: URLs', () => {
    const css = '@font-face{src:url(/fonts/carlito/carlito-400-latin.woff2) format("woff2")}';
    expect(inlineFonts(css, font)).toBe(
      `@font-face{src:url(data:font/woff2;base64,${Buffer.from('font:carlito-400-latin.woff2').toString('base64')}) format("woff2")}`);
  });
  it('fails closed on any other URL: the renderer would silently miss it', () => {
    expect(() => inlineFonts('a{background:url(/image/x.png)}', font)).toThrow(/still loads a URL/);
    expect(() => inlineFonts('a{background:url("https://example.com/x.png")}', font)).toThrow(/still loads a URL/);
    expect(() => inlineFonts('@font-face{src:url(/fonts/carlito/../../x.woff2)}', font)).toThrow(/still loads a URL/);
    expect(inlineFonts('a{background:url(data:image/png;base64,AA==)}', font)).toContain('data:image/png');
  });
});

describe('printDocument', () => {
  it('is one self-contained document in English, title escaped, no way out of the style element', () => {
    const html = printDocument({ title: 'A <b> & "B"', markup: '<p>x</p>', css: 'p{color:red}</style><script>' });
    expect(html.startsWith('<!DOCTYPE html><html lang="en">')).toBe(true);
    expect(html).toContain('<title>A &lt;b&gt; &amp; &quot;B&quot;</title>');
    expect(html).not.toContain('</style><script>');
    expect(html).toContain('<body class="pdf-export"><p>x</p></body>');
  });
});

describe('countPdfPages', () => {
  it('counts page objects, not the page tree', () => {
    const pdf = Buffer.from('1 0 obj << /Type /Pages /Count 2 >> 2 0 obj << /Type /Page >> 3 0 obj <</Type/Page/Parent 1 0 R>>', 'latin1');
    expect(countPdfPages(pdf)).toBe(2);
  });
});

describe('one-page fit record', () => {
  beforeEach(() => resetOnePageFitForTests());
  it('reports the larger count of the current content, per key, and forgets older content', () => {
    expect(onePagePages()).toBeUndefined();
    recordOnePageFit('resume:single', 1);
    recordOnePageFit('resume:single:owner', 2);
    expect(onePagePages()).toBe(2);
    const before = getContentGeneration();
    onContentChanged();
    expect(getContentGeneration()).toBe(before + 1);
    expect(onePagePages()).toBeUndefined();
  });
});

describe('fitOnePage (the one-page overflow policy)', () => {
  // pages(trim): what a render with `trim` oldest entries shortened would give.
  const run = async (pages: (trim: number) => number, entries: number) => {
    const tried: number[] = [];
    const result = await fitOnePage(async (trim) => { tried.push(trim); return { pages: pages(trim), trim }; }, entries);
    return { result, tried };
  };
  it('ships the untrimmed render when it fits', async () => {
    const { result, tried } = await run(() => 1, 8);
    expect(result).toEqual({ pages: 1, trim: 0 });
    expect(tried).toEqual([0]);
  });
  it('trims as few of the oldest entries as needed', async () => {
    for (const needed of [1, 2, 3, 5, 8]) {
      const { result, tried } = await run((trim) => (trim >= needed ? 1 : 2), 8);
      expect(result).toEqual({ pages: 1, trim: needed });
      expect(tried.length).toBeLessThanOrEqual(5);
    }
  });
  it('ships the fully trimmed render when nothing fits (the admin gets warned)', async () => {
    const { result, tried } = await run(() => 2, 8);
    expect(result).toEqual({ pages: 2, trim: 8 });
    expect(tried).toEqual([0, 8]);
  });
});

describe('CvSheet for print', () => {
  const now = Date.UTC(2026, 11, 9);
  const y = (year: number) => Date.UTC(year, 2, 1);
  const bullets = '- one\n- two\n- three';
  const data: any = {
    personalInfo: {
      fullName: 'Test Person', summary: 'Hi.', address: 'Munich, Germany', email: 'a@example.invalid', phone: '',
      websites: { GitHub: 'https://github.com/x', Website: 'https://example.com' },
    },
    skills: { description: '' },
    resumeSections: [{ name: 'jobExperience', order: 9, isVisible: true }, { name: 'projects', order: 8, isVisible: true }],
    jobExperience: [
      { _id: 'old', title: 'Old job', isVisible: true, startDate: y(2015), endDate: y(2018), description: bullets },
      { _id: 'mid', title: 'Mid job', isVisible: true, startDate: y(2018), endDate: y(2021), description: bullets },
      { _id: 'new', title: 'New job', isVisible: true, startDate: y(2021), endDate: 0, description: bullets },
    ],
    projects: [{ _id: 'p', title: 'Side thing', isVisible: true, startDate: y(2016), endDate: 0, description: bullets }],
    education: [], internships: [], publications: [], certifications: [], hobbies: [], languages: [],
  };
  const render = (props: object, d = data) => renderToStaticMarkup(createElement(CvSheet, { data: d, now, ...props }));
  const count = (html: string, title: string) => {
    const at = html.indexOf(title);
    const next = html.indexOf('<article', at);
    return (html.slice(at, next < 0 ? undefined : next).match(/<li>/g) ?? []).length;
  };

  it('the one-page print has the header band instead of the intro', () => {
    const html = render({ variant: 'onePage', print: true, intro: createElement('p', null, 'INTRO') });
    expect(html).toContain('<h1>Test Person</h1>');
    expect(html).not.toContain('INTRO');
    expect(render({ variant: 'onePage', intro: createElement('p', null, 'INTRO') })).not.toContain('<h1>Test Person</h1>');
  });
  it('trim N: the N oldest entries across experience and projects keep one bullet', () => {
    const html = render({ variant: 'onePage', print: true, trim: 2 });
    expect([count(html, 'Old job'), count(html, 'Side thing'), count(html, 'Mid job'), count(html, 'New job')]).toEqual([1, 1, 3, 3]);
    const none = render({ variant: 'onePage', print: true });
    expect([count(none, 'Old job'), count(none, 'Side thing')]).toEqual([3, 3]);
  });
  it('marks the country and the website link for print to hide, and shows a phone only when the data has one', () => {
    const html = render({});
    expect(html).toMatch(/Munich<span class="[^"]*">, Germany<\/span>/);
    expect(html).toMatch(/<a href="https:\/\/example.com\/?" rel="noopener noreferrer" class="[^"]+">/);
    expect(html).not.toContain('tel:');
    const owner = render({}, { ...data, personalInfo: { ...data.personalInfo, phone: '+49 (151) 234-5' } });
    expect(owner).toContain('href="tel:+491512345"');
  });
});

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';

import { CvSheet } from '@/components/cv/CvSheet';
import { getContentGeneration, onContentChanged } from '@/lib/content-version';
import { MAX_RENDERS, fitOnePage, onePageLeftOut, onePagePages, recordOnePageFit, resetOnePageFitForTests } from '@/lib/pdf-fit';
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
  it('prints <details> open (a closed one adds a blank page in Chromium on Linux)', () => {
    const html = printDocument({ title: 't', markup: '<details><summary>n</summary></details><details open=""><summary>m</summary></details><p>&lt;details&gt;</p>', css: '' });
    expect(html).toContain('<details open><summary>n</summary></details>');
    expect(html).not.toContain('<details open open');
    expect(html).toContain('&lt;details&gt;');
  });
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
  it('never renders more than MAX_RENDERS times and ships the best fit found', async () => {
    const { result, tried } = await run((trim) => (trim >= 400 ? 1 : 2), 1000);
    expect(tried.length).toBeLessThanOrEqual(MAX_RENDERS);
    expect(result.pages).toBe(1);
    expect(result.trim).toBeLessThan(1000); // the search got below the fully shortened render
    expect(result.trim).toBeGreaterThanOrEqual(400);
  });
  it('stops searching when its time budget is spent and ships the best fit so far', async () => {
    const tried: number[] = [];
    const result = await fitOnePage(async (trim) => { tried.push(trim); return { pages: trim >= 40 ? 1 : 2, trim }; }, 100, -1);
    expect(tried).toEqual([0, 100]); // no bisecting at all
    expect(result).toEqual({ pages: 1, trim: 100 });
  });
});

describe('what the one-page PDF leaves out', () => {
  it('is the list of the render that took the most steps for the current content, and null before any render', () => {
    resetOnePageFitForTests();
    expect(onePageLeftOut()).toBeNull();
    recordOnePageFit('resume:single', 1, undefined, ['Interests'], 3);
    recordOnePageFit('resume:single:owner', 1, undefined, ['Education details', 'Interests'], 5);
    expect(onePageLeftOut()).toEqual(['Education details', 'Interests']);
    resetOnePageFitForTests();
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
    const at = html.indexOf(title, html.indexOf('<article')); // in the entries, not the header's title line
    const next = html.indexOf('<article', at);
    return (html.slice(at, next < 0 ? undefined : next).match(/<li>/g) ?? []).length;
  };

  it('the one-page print has the header band instead of the intro', () => {
    const html = render({ variant: 'onePage', print: true, intro: createElement('p', null, 'INTRO') });
    expect(html).toContain('<h1>Test Person</h1>');
    expect(html).not.toContain('INTRO');
    expect(render({ variant: 'onePage', intro: createElement('p', null, 'INTRO') })).not.toContain('<h1>Test Person</h1>');
  });
  it('step N: the ladder in order: education, project descriptions (oldest first), oldest job bullets, interests, font', () => {
    const full: any = {
      ...data,
      resumeSections: ['jobExperience', 'education', 'projects', 'hobbies'].map((name, i) => ({ name, order: 9 - i, isVisible: true })),
      education: [{ _id: 'e', title: 'A degree', place: 'Uni', isVisible: true, startDate: y(2010), endDate: y(2014), grade: '1.0', topic: 'THESISTOPIC' }],
      projects: [
        { _id: 'p1', title: 'Old project', isVisible: true, startDate: y(2012), description: 'OLDDESC' },
        { _id: 'p2', title: 'New project', isVisible: true, startDate: y(2020), description: 'NEWDESC' },
      ],
      hobbies: [{ title: 'Chess', order: 1, isVisible: true }],
    };
    const at = (step: number) => render({ variant: 'onePage', print: true, step }, full);
    const none = at(0);
    expect(none).toContain('THESISTOPIC');
    expect(none).toContain('OLDDESC');
    expect(none).toContain('Chess');
    expect(none).not.toContain('tight');
    const one = at(1); // education: degree, school and dates only
    expect(one).not.toContain('THESISTOPIC');
    expect(one).toContain('A degree');
    expect(one).toContain('OLDDESC');
    const two = at(2); // the oldest project loses its description first
    expect(two).not.toContain('OLDDESC');
    expect(two).toContain('NEWDESC');
    expect(two).toContain('Old project');
    expect(at(3)).not.toContain('NEWDESC');
    // jobs: Old job is the oldest, then Mid job, then New job (3 bullets each); steps 4-6
    expect([count(at(4), 'Old job'), count(at(4), 'Mid job')]).toEqual([1, 3]);
    expect([count(at(5), 'Old job'), count(at(5), 'Mid job'), count(at(5), 'New job')]).toEqual([1, 1, 3]);
    expect(at(6)).toContain('Chess');
    expect(at(7)).not.toContain('Chess'); // interests
    expect(at(7)).not.toMatch(/Cv_tight|tight/);
    expect(at(8)).toMatch(/tight/); // the font step is last
    expect(at(99)).toMatch(/tight/);
  });
  it('the full variant and the editor ignore the step', () => {
    const full = render({ step: 5 });
    expect(count(full, 'Old job')).toBe(3);
    const editing = render({ variant: 'onePage', print: true, step: 5, edit: { entry: (_c: string, _r: unknown, v: any) => v, sectionTools: () => null, sectionAdd: () => null, isSectionHidden: () => false, block: (_k: string, v: any) => v } });
    expect(count(editing, 'Old job')).toBe(3);
  });
  it('keeps a title derived from the current job off the PDFs, and prints a title the CV has', () => {
    const line = (d = data) => render({}, d).match(/<p class="([^"]*title[^"]*)">/)?.[1];
    expect(line()).toMatch(/screen/);
    expect(line({ ...data, personalInfo: { ...data.personalInfo, title: 'Engineer' } })).not.toMatch(/screen/);
  });
  it('marks the country for print to hide, has no link to the site itself, and shows a phone only when the data has one', () => {
    const html = render({});
    expect(html).toMatch(/Munich<span class="[^"]*">, Germany<\/span>/);
    expect(html).not.toContain('Website');
    expect(html).not.toContain('tel:');
    const owner = render({}, { ...data, personalInfo: { ...data.personalInfo, phone: '+49 (151) 234-5' } });
    expect(owner).toContain('href="tel:+491512345"');
  });
});

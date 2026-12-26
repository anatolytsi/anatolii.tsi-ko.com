import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';

import { CvSheet } from '@/components/cv/CvSheet';
import { getContentGeneration, onContentChanged } from '@/lib/content-version';
import { onePagePages, recordOnePageFit, resetOnePageFitForTests } from '@/lib/pdf-fit';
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
  it('the one-page PDF has every visible entry in full, except what the owner left out of it', () => {
    const full: any = {
      ...data,
      resumeSections: ['jobExperience', 'education', 'projects', 'certifications', 'hobbies'].map((name, i) => ({ name, order: 9 - i, isVisible: true })),
      education: [{ _id: 'e', title: 'A degree', isVisible: true, startDate: y(2010), endDate: y(2014), topic: 'THESISTOPIC', description: bullets }],
      certifications: [1, 2, 3, 4, 5].map((i) => ({ _id: `c${i}`, title: `Course ${i}`, issuer: 'School', isVisible: true, date: y(2010 + i), ...(i === 2 ? { onePage: false } : i === 3 ? { onePage: true } : {}) })),
      hobbies: [{ title: 'Chess', order: 1, isVisible: true }],
    };
    const one = render({ variant: 'onePage', print: true }, full);
    expect([count(one, 'Old job'), count(one, 'A degree')]).toEqual([3, 3]); // no bullets cut
    expect(one).toContain('THESISTOPIC');
    expect(one).toContain('Chess');
    expect(one.match(/Course \d/g)).toEqual(['Course 5', 'Course 4', 'Course 3', 'Course 1']);
    const off = render({ variant: 'onePage', print: true }, {
      ...full,
      resumeSections: full.resumeSections.map((x: any) => (x.name === 'hobbies' ? { ...x, onePage: false } : x)),
      jobExperience: data.jobExperience.map((x: any) => (x._id === 'mid' ? { ...x, onePage: false } : x)),
    });
    expect(off).not.toContain('Chess');
    expect(off).not.toContain('Mid job');
    expect(off).toContain('Old job');
    // The page and the full PDF have all of it.
    const page = render({}, { ...full, resumeSections: full.resumeSections.map((x: any) => ({ ...x, onePage: false })) });
    expect(page).toContain('Chess');
    expect(page.match(/Course \d/g)).toHaveLength(5);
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

import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { CvSheet, type SheetEdit } from '@/components/cv/CvSheet';

const now = Date.UTC(2026, 11, 9);
const y = (year: number) => Date.UTC(year, 2, 1);

const data: any = {
  personalInfo: { fullName: 'Test Person', summary: '' },
  skills: { description: '**Code** C, Python' },
  languages: [
    { _id: 'l1', title: 'German', level: 'B2', order: 1, isVisible: true },
    { _id: 'l2', title: 'English', level: 'C1', order: 2, isVisible: true },
  ],
  resumeSections: [
    { name: 'skills', order: 9, isVisible: true },
    { name: 'jobExperience', order: 8, isVisible: true },
    { name: 'projects', order: 7, isVisible: false },
    { name: 'publications', order: 6, isVisible: true },
  ],
  jobExperience: [
    { _id: 'j1', title: 'Shown job', isVisible: true, startDate: y(2020), endDate: 0 },
    { _id: 'j2', title: 'Hidden job', isVisible: false, startDate: y(2019), endDate: y(2020) },
    { _id: 'j3', title: 'Future job', isVisible: true, startDate: y(2027), endDate: 0 },
  ],
  projects: [{ _id: 'p1', title: 'A project', isVisible: true, startDate: y(2021), endDate: 0 }],
  publications: [],
  education: [], internships: [], certifications: [], hobbies: [],
};

const edit: SheetEdit = {
  entry: (collection, record, view) => createElement('div', { 'data-entry': `${collection}:${record._id}` }, view),
  sectionTools: (name) => createElement('i', { 'data-tools': name }),
  sectionAdd: (name) => createElement('i', { 'data-add': name }),
  isSectionHidden: (name) => name === 'projects',
  isSectionOffOnePage: () => false,
  block: (kind, view) => createElement(Fragment, null, createElement('i', { 'data-block': kind }), view),
};

const render = (withEdit: boolean) => renderToStaticMarkup(createElement(CvSheet, { data, now, edit: withEdit ? edit : undefined }));

describe('CvSheet for visitors', () => {
  it('drops hidden and future entries, hidden and empty sections', () => {
    const html = render(false);
    expect(html).toContain('Shown job');
    expect(html).not.toContain('Hidden job');
    expect(html).not.toContain('Future job');
    expect(html).not.toContain('A project');
    expect(html).not.toContain('Publication');
    expect(html).not.toContain('data-');
  });

  it('lists languages highest order first, as the editor does', () => {
    expect(render(false)).toMatch(/English C1, German B2/);
  });
});

describe('CvSheet in the editor', () => {
  const html = render(true);
  it('shows every entry and section, each wrapped by the editor', () => {
    for (const id of ['jobExperience:j1', 'jobExperience:j2', 'jobExperience:j3', 'projects:p1']) expect(html).toContain(`data-entry="${id}"`);
  });
  it('shows empty and hidden sections with their tools and Add button, hidden ones marked', () => {
    expect(html).toContain('data-tools="publications"');
    expect(html).toContain('data-add="publications"');
    expect(html).toContain('Hidden from visitors');
  });
  it('lets the editor wrap the header and skills blocks', () => {
    expect(html).toContain('data-block="header"');
    expect(html).toContain('data-block="skills"');
  });
});

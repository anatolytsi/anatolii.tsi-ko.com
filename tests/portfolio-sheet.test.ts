import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { PortfolioSheet, publicProjects } from '@/components/portfolio/PortfolioSheet';
import type { IPortfolioExperience } from '@/components/portfolio/PortfolioExperience';
import { countProjects, splitFigure } from '@/lib/cv-format';

const now = Date.UTC(2026, 11, 8);
const year = (y: number) => Date.UTC(y, 5, 1);

const item = (id: string, over: Partial<IPortfolioExperience['experience']> = {}, description = 'Text', kind: IPortfolioExperience['kind'] = 'project'): IPortfolioExperience => ({
  _id: `pf-${id}`,
  kind,
  description,
  experience: { _id: id, title: `Title ${id}`, isVisible: true, startDate: year(2019), endDate: year(2022), ...over } as any,
});

const render = (items: IPortfolioExperience[], onAdd?: () => void) =>
  renderToStaticMarkup(createElement(PortfolioSheet, { items, now, onAdd }));

describe('splitFigure', () => {
  it('takes the first image out of the text and leaves later ones', () => {
    const md = 'Intro\n\n![Board, top](/api/portfolio/file/a.jpg)\n\nMore ![b](/api/portfolio/file/b.jpg)';
    expect(splitFigure(md)).toEqual({
      figure: { src: '/api/portfolio/file/a.jpg', alt: 'Board, top' },
      text: 'Intro\n\n\nMore ![b](/api/portfolio/file/b.jpg)',
    });
  });
  it('keeps the rest of the line and skips code', () => {
    const md = '```\n![x](/api/portfolio/file/x.jpg)\n```\nSee `![y](/y.jpg)` and ![z](/api/portfolio/file/z.png "t") here';
    const { figure, text } = splitFigure(md);
    expect(figure).toEqual({ src: '/api/portfolio/file/z.png', alt: 'z' });
    expect(text).toBe('```\n![x](/api/portfolio/file/x.jpg)\n```\nSee `![y](/y.jpg)` and  here');
  });
  it('returns no figure without an image', () => {
    expect(splitFigure('  Just text \n')).toEqual({ figure: null, text: 'Just text' });
  });
});

describe('countProjects', () => {
  it('spells small numbers', () => {
    expect(countProjects(1)).toBe('One project');
    expect(countProjects(3)).toBe('Three projects');
    expect(countProjects(12)).toBe('12 projects');
  });
});

describe('publicProjects', () => {
  it('keeps written, visible, started entries, newest first', () => {
    const items = [
      item('old', { startDate: year(2010), endDate: year(2012) }),
      item('empty', {}, '  '),
      item('hidden', { isVisible: false }),
      item('future', { startDate: year(2030), endDate: 0 }),
      item('ongoing', { startDate: year(2023), endDate: 0 }),
      item('mid'),
    ];
    expect(publicProjects(items, now).map((p) => p.experience._id)).toEqual(['ongoing', 'mid', 'old']);
  });
});

describe('PortfolioSheet', () => {
  it('shows one project without an index', () => {
    const html = render([item('a', { stack: 'C / RTOS' })]);
    expect(html).toContain('Selected project<');
    expect(html).toContain('One project in more depth');
    expect(html).not.toContain('href="#p-a"');
    expect(html).toContain('id="p-a"');
    expect(html).toContain('<b>C</b>');
    expect(html).toContain('2019 – 2022');
  });
  it('lists projects in an index from two up', () => {
    const html = render([item('a'), item('b', {}, 'Text', 'job')]);
    expect(html).toContain('Two projects in more depth');
    expect(html).toContain('href="#p-a"');
    expect(html).toContain('href="#p-b"');
    expect(html).toContain('fa-suitcase');
    expect(html).toContain('fa-ruler-combined');
  });
  it('puts the first safe image in a figure with its caption', () => {
    const html = render([item('a', {}, '![Unit](/api/portfolio/file/u.jpg)\n\nBody')]);
    expect(html).toMatch(/<figure[^>]*><img src="\/api\/portfolio\/file\/u.jpg"[^>]*alt="Unit"\/><figcaption>Unit<\/figcaption><\/figure>/);
    expect(html.match(/<img/g)).toHaveLength(1);
  });
  it('writes the role line as "Org, City · work type", with project links', () => {
    const html = render([item('a', { place: 'LION Smart', placeLocation: 'Garching', workType: 'Part-time',
      websites: [{ name: 'Code', link: 'https://github.com/x/y' }, { name: 'Bad', link: 'javascript:alert(1)' }] } as any)]);
    expect(html).toMatch(/<p class="[^"]*kind[^"]*">LION Smart, Garching\u00a0· Part-time<\/p>/);
    expect(html).toContain('fa-github');
    expect(html).toContain('href="https://github.com/x/y"');
    expect(html).not.toContain('javascript:');
  });
  it('drops an unsafe first image', () => {
    const html = render([item('a', {}, '![x](https://evil.example/x.jpg)\n\nBody')]);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('evil.example');
  });
  it('shows the visitor and admin empty states', () => {
    const visitor = render([item('a', {}, '')]);
    expect(visitor).toContain('No projects are written up here yet');
    expect(visitor).not.toContain('<button');
    const admin = render([], vi.fn());
    expect(admin).toContain('Add a project</button>');
  });
});

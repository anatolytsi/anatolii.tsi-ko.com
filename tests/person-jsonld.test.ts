import { createElement, Fragment, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/head', () => ({ default: ({ children }: { children: ReactNode }) => createElement(Fragment, null, children) }));

import { SeoHead } from '@/components/common/SeoHead';
import type { IResumeProps } from '@/lib/cv-types';
import { buildPersonJsonLd, serializeJsonLd } from '@/lib/person-jsonld';

const now = Date.UTC(2026, 11, 10);
const site = 'https://example.com';
const job = (place: string, over: object = {}) =>
  ({ title: 'Engineer', place, isVisible: true, startDate: Date.UTC(2022, 0), endDate: 0, ...over });

const data = (info: object = {}, over: object = {}) => ({
  resumeSections: [{ name: 'jobExperience', isVisible: true, order: 1 }],
  personalInfo: {
    fullName: 'Sample Person', title: 'Software Engineer', address: 'Munich, Germany', phone: '+49 555 0100',
    photoSrc: '/api/resume/file/media-a.jpg',
    websites: { LinkedIn: 'https://linkedin.com/in/example', GitHub: 'https://github.com/example', Website: site },
    ...info,
  },
  jobExperience: [job('Current Co', { placeLink: 'https://current.example' })],
  ...over,
}) as unknown as IResumeProps;

describe('buildPersonJsonLd', () => {
  it('describes the person from public fields, never the phone', () => {
    const person = buildPersonJsonLd(data(), { site, now, locality: true });
    expect(person).toStrictEqual({
      '@context': 'https://schema.org',
      '@type': 'Person',
      name: 'Sample Person',
      jobTitle: 'Software Engineer',
      url: 'https://example.com/',
      image: 'https://example.com/api/resume/file/media-a.jpg',
      sameAs: ['https://linkedin.com/in/example', 'https://github.com/example'],
      worksFor: { '@type': 'Organization', name: 'Current Co', url: 'https://current.example' },
      address: { '@type': 'PostalAddress', addressLocality: 'Munich' },
    });
    expect(JSON.stringify(person)).not.toContain('555');
  });

  it('leaves out what is missing', () => {
    const person = buildPersonJsonLd(
      data({ title: ' ', photoSrc: '//other.example/a.jpg', websites: { GitHub: 'javascript:alert(1)' } }, { jobExperience: [] }),
      { site: '', now },
    );
    expect(person).toStrictEqual({ '@context': 'https://schema.org', '@type': 'Person', name: 'Sample Person' });
    expect(buildPersonJsonLd(data({ fullName: '' }), { site, now })).toBeNull();
  });

  it('ignores jobs a visitor does not see, as the admin data holds them', () => {
    const jobs = [
      job('Hidden Co', { isVisible: false, startDate: Date.UTC(2025, 0) }),
      job('Future Co', { startDate: Date.UTC(2027, 0) }),
      job('Past Co', { endDate: Date.UTC(2023, 0) }),
      job('Current Co'),
    ];
    expect(buildPersonJsonLd(data({}, { jobExperience: jobs }), { site, now })?.worksFor)
      .toStrictEqual({ '@type': 'Organization', name: 'Current Co' });
  });

  it('names no employer while the Experience section is hidden', () => {
    const hidden = data({}, { resumeSections: [{ name: 'jobExperience', isVisible: false, order: 1 }] });
    expect(buildPersonJsonLd(hidden, { site, now })).not.toHaveProperty('worksFor');
  });
});

describe('the data block', () => {
  const name = 'Eve </script><script>alert(1)</script> <!-- \u2028\u2029 end';

  it('cannot be closed by a value, and still parses to it', () => {
    const json = serializeJsonLd(buildPersonJsonLd(data({ fullName: name }), { site, now }));
    expect(json).not.toMatch(/[<\u2028\u2029]/);
    expect(JSON.parse(json).name).toBe(name);
  });

  it('is printed escaped by SeoHead, and only when given', () => {
    const render = (jsonLd?: Record<string, unknown>) =>
      renderToStaticMarkup(createElement(SeoHead, { title: 't', description: 'd', path: '/', jsonLd }));
    const html = render({ name });
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html.match(/<\/script/g)).toHaveLength(1);
    expect(html).toContain('<script type="application/ld+json">{"name":"Eve \\u003c/script>');
    expect(render()).not.toContain('<script');
  });
});

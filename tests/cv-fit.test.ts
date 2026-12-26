import { describe, expect, it } from 'vitest';

import { appliedFit, fitNotes, fitSteps } from '@/lib/cv-fit';

const now = Date.UTC(2026, 11, 9);
const y = (year: number) => Date.UTC(year, 2, 1);
const data: any = {
  resumeSections: ['jobExperience', 'internships', 'education', 'projects', 'hobbies'].map((name) => ({ name, order: 1, isVisible: true })),
  jobExperience: [
    { _id: 'j-new', title: 'New', isVisible: true, startDate: y(2022), description: '- a\n- b' },
    { _id: 'j-old', title: 'Old', isVisible: true, startDate: y(2012), description: '- a\n- b' },
    { _id: 'j-hidden', title: 'Hidden', isVisible: false, startDate: y(2010), description: '- a' },
    { _id: 'j-future', title: 'Future', isVisible: true, startDate: y(2030), description: '- a' },
  ],
  internships: [{ _id: 'i', title: 'Intern', isVisible: true, startDate: y(2015), description: '- a\n- b' }],
  education: [{ _id: 'e', title: 'Degree', isVisible: true, startDate: y(2008), grade: '1.0' }],
  projects: [
    { _id: 'p-new', title: 'P new', isVisible: true, startDate: y(2021), description: 'text' },
    { _id: 'p-old', title: 'P old', isVisible: true, startDate: y(2011), description: 'text' },
    { _id: 'p-bare', title: 'P bare', isVisible: true, startDate: y(2005) },
  ],
  hobbies: [{ title: 'Chess', isVisible: true }],
};

describe('fitSteps (the one-page CV ladder)', () => {
  const steps = fitSteps(data, now);
  it('lists education, project descriptions oldest first, job bullets oldest first, interests, font', () => {
    expect(steps.map((s: any) => s.kind === 'description' || s.kind === 'bullets' ? `${s.kind}:${s.item._id}` : s.kind)).toEqual([
      'education', 'description:p-old', 'description:p-new', 'bullets:j-old', 'bullets:i', 'bullets:j-new', 'interests', 'font',
    ]);
  });
  it('skips what visitors do not see, and what has nothing to shorten', () => {
    const kinds = JSON.stringify(steps);
    expect(kinds).not.toContain('j-hidden');
    expect(kinds).not.toContain('j-future');
    expect(kinds).not.toContain('p-bare');
    const bare = fitSteps({ ...data, education: [], hobbies: [], projects: [], jobExperience: [], internships: [] }, now);
    expect(bare).toEqual([{ kind: 'font' }]);
  });
  it('adds only steps that change something', () => {
    const prose = fitSteps({ ...data, jobExperience: [{ _id: 'a', title: 'A', isVisible: true, startDate: y(2000), description: 'Prose only.' }, { _id: 'b', title: 'B', isVisible: true, startDate: y(2001), description: '- one' }], internships: [], education: [{ _id: 'e', title: 'D', isVisible: true, startDate: y(2008) }], projects: [], hobbies: [] }, now);
    expect(prose).toEqual([{ kind: 'font' }]); // no bullets to cut, no education detail, no interests
  });
  it('skips the steps of a hidden section', () => {
    const hidden = (names: string[]) => data.resumeSections.map((s: any) => ({ ...s, isVisible: !names.includes(s.name) }));
    const kinds = fitSteps({ ...data, resumeSections: hidden(['education', 'projects', 'hobbies']) }, now).map((s) => s.kind);
    expect(kinds).toEqual(['bullets', 'bullets', 'bullets', 'font']);
  });
  it('puts an entry without a start date last, not first', () => {
    const undated = fitSteps({ ...data, jobExperience: [{ _id: 'u', title: 'U', isVisible: true, description: '- a\n- b' }, ...data.jobExperience], education: [], projects: [], hobbies: [] }, now);
    expect(undated.map((s: any) => s.item?._id).filter(Boolean)).toEqual(['j-old', 'i', 'j-new', 'u']);
  });
  it('first sets the certificates of an issuer with many as one paragraph, and can leave that step out', () => {
    const cert = (issuer: string, i: number, isVisible = true) => ({ title: `C${i}`, issuer, date: y(2010 + i), isVisible });
    const resumeSections = [...data.resumeSections, { name: 'certifications', order: 1, isVisible: true }];
    const four = { ...data, resumeSections, certifications: [1, 2, 3, 4].map((i) => cert('School', i)) };
    const withCerts = fitSteps(four, now);
    expect(withCerts.slice(0, 2).map((s) => s.kind)).toEqual(['certificates', 'education']);
    expect([appliedFit(withCerts, 0).compactCertificates, appliedFit(withCerts, 2).compactCertificates]).toEqual([false, true]);
    const kept = appliedFit(withCerts, 2, true);
    expect([kept.compactCertificates, kept.compactEducation]).toEqual([false, true]);
    expect(fitNotes(withCerts, 2)).toEqual(['certificate dates', 'Education details']);
    expect(fitNotes(withCerts, 2, true)).toEqual(['Education details']);
    // Nothing to shorten: a hidden certificate leaves three, or the section is hidden.
    const three = { ...four, certifications: [...four.certifications.slice(0, 3), cert('School', 4, false)] };
    expect(fitSteps(three, now)[0].kind).toBe('education');
    expect(fitSteps({ ...four, resumeSections: data.resumeSections }, now)[0].kind).toBe('education');
  });
  it('applies a prefix of the ladder', () => {
    const none = appliedFit(steps, 0);
    expect([none.compactEducation, none.noDescription.size, none.oneBullet.size, none.noInterests, none.tight]).toEqual([false, 0, 0, false, false]);
    const some = appliedFit(steps, 4);
    expect([some.compactEducation, some.noDescription.size, some.oneBullet.size, some.noInterests, some.tight]).toEqual([true, 2, 1, false, false]);
    const all = appliedFit(steps, steps.length);
    expect([all.noInterests, all.tight]).toEqual([true, true]);
  });
  it('says in words what a step count leaves out', () => {
    expect(fitNotes(steps, 0)).toEqual([]);
    expect(fitNotes(steps, 4)).toEqual(['Education details', '2 project descriptions', 'bullets of 1 older entry']);
    expect(fitNotes(steps, steps.length)).toEqual([
      'Education details', '2 project descriptions', 'bullets of 3 older entries', 'Interests', 'smaller text (8.5 pt)',
    ]);
  });
});

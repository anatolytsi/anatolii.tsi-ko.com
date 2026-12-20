import { describe, expect, it } from 'vitest';

import { appliedFit, fitNotes, fitSteps } from '@/lib/cv-fit';

const now = Date.UTC(2026, 11, 9);
const y = (year: number) => Date.UTC(year, 2, 1);
const data: any = {
  jobExperience: [
    { _id: 'j-new', title: 'New', isVisible: true, startDate: y(2022), description: '- a\n- b' },
    { _id: 'j-old', title: 'Old', isVisible: true, startDate: y(2012), description: '- a\n- b' },
    { _id: 'j-hidden', title: 'Hidden', isVisible: false, startDate: y(2010), description: '- a' },
    { _id: 'j-future', title: 'Future', isVisible: true, startDate: y(2030), description: '- a' },
  ],
  internships: [{ _id: 'i', title: 'Intern', isVisible: true, startDate: y(2015), description: '- a\n- b' }],
  education: [{ _id: 'e', title: 'Degree', isVisible: true, startDate: y(2008) }],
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
    expect(fitNotes(steps, 4)).toEqual(['Education details', '2 project descriptions', 'bullets of 1 older job']);
    expect(fitNotes(steps, steps.length)).toEqual([
      'Education details', '2 project descriptions', 'bullets of 3 older jobs', 'Interests', 'smaller text (8.5 pt)',
    ]);
  });
});

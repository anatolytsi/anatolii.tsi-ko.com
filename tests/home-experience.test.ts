import { describe, expect, it } from 'vitest';

import type { IJobExperience } from '@/lib/cv-types';
import { homeExperience } from '@/lib/home-experience';

const now = Date.UTC(2026, 11, 10);
const job = (title: string, year: number, over: Partial<IJobExperience> = {}): IJobExperience =>
  ({ title, place: 'Example', isVisible: true, startDate: Date.UTC(year, 0), endDate: Date.UTC(year, 11), ...over });
const shown = [{ name: 'jobExperience', isVisible: true, order: 1 }];
const titles = (jobExperience: IJobExperience[], resumeSections: unknown = shown) =>
  homeExperience({ jobExperience, resumeSections }, now).map((j) => j.title);

describe('homeExperience', () => {
  it('keeps the 4 newest, ongoing jobs first', () => {
    const jobs = [job('A', 2016), job('B', 2018), job('Ongoing', 2015, { endDate: 0 }), job('C', 2022), job('D', 2020)];
    expect(titles(jobs)).toEqual(['Ongoing', 'C', 'D', 'B']);
  });

  it('leaves out thesis and internship titles in any case, before counting to 4', () => {
    const jobs = [
      job("Master's Thesis", 2025), job('INTERNSHIP Firmware', 2024),
      job('A', 2023), job('B', 2022), job('C', 2021), job('D', 2020), job('E', 2019),
    ];
    expect(titles(jobs)).toEqual(['A', 'B', 'C', 'D']);
  });

  it('leaves out hidden, undated and not yet started jobs', () => {
    const jobs = [
      job('Hidden', 2020, { isVisible: false }),
      job('Undated', 2020, { startDate: undefined }),
      job('Future', 2027, { endDate: 0 }),
      job('Engineer', 2019),
    ];
    expect(titles(jobs)).toEqual(['Engineer']);
  });

  it('is empty when the section is hidden or absent, or there are no jobs', () => {
    const jobs = [job('Engineer', 2019)];
    expect(titles(jobs, [{ name: 'jobExperience', isVisible: false, order: 1 }])).toEqual([]);
    expect(titles(jobs, [{ name: 'education', isVisible: true, order: 1 }])).toEqual([]);
    expect(titles([])).toEqual([]);
  });

  it('does not reorder the caller\'s list', () => {
    const jobs = [job('Old', 2016), job('New', 2022)];
    titles(jobs);
    expect(jobs.map((j) => j.title)).toEqual(['Old', 'New']);
  });
});

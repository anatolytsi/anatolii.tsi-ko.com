import { newestFirst } from '@/lib/cv-format';
import type { IJobExperience, IResumeProps, IResumeSection } from '@/lib/cv-types';

/**
 * The home page's "Experience": the 4 newest jobs that are visible and have started, without thesis and internship
 * entries. Empty when the CV's jobExperience section is hidden (the public data then has no such section).
 */
export const homeExperience = (
  data: Pick<IResumeProps, 'resumeSections' | 'jobExperience'>,
  now: number,
): IJobExperience[] => {
  const sections: IResumeSection[] = data.resumeSections ?? [];
  if (!sections.some((section) => section.name === 'jobExperience' && section.isVisible)) return [];
  return (data.jobExperience ?? [])
    .filter((job) => job.isVisible && !!job.startDate && job.startDate < now && !/thesis|internship/i.test(job.title))
    .sort(newestFirst)
    .slice(0, 4);
};

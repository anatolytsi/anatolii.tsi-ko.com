import type { IJobExperience, IResumeProps } from '@/lib/cv-types';
import { newestFirst } from '@/lib/cv-format';

export type Role = { title: string; at?: string };
type Source = Pick<IResumeProps, 'personalInfo' | 'jobExperience' | 'resumeSections'>;

/** The newest running job a visitor can see: none while the Experience section is hidden. */
export const currentJob = (data: Source, now: number): IJobExperience | undefined => {
  const sections: { name: string; isVisible: boolean }[] = data.resumeSections ?? [];
  if (!sections.some((section) => section.name === 'jobExperience' && section.isVisible)) return undefined;
  return (data.jobExperience ?? [])
    .filter((job) => job.isVisible && (job.startDate ?? 0) < now && (!job.endDate || job.endDate > now))
    .sort(newestFirst)[0];
};

/** The line under the name: the CV's own title if it has one, else the current job. Null when there is neither. */
export const currentRole = (data: Source, now: number): Role | null => {
  const info = data.personalInfo;
  if (info?.title?.trim()) return { title: info.title.trim(), at: info.titleAt?.trim() };
  const job = currentJob(data, now);
  return job ? { title: job.title.trim(), at: job.place?.trim() } : null;
};

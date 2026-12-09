import type { IPortfolioExperience } from '@/lib/cv-types';
import { newestFirst } from '@/lib/cv-format';

/** What a visitor sees (the admin's data also holds hidden, future and unwritten entries), newest first. */
export const publicProjects = (items: IPortfolioExperience[], now: number): IPortfolioExperience[] =>
  items
    .filter(({ description, experience: e }) =>
      description?.trim() && e.isVisible !== false && (!e.startDate || e.startDate < now))
    .sort((a, b) => newestFirst(a.experience, b.experience));

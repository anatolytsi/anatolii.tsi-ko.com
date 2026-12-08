import type { IPortfolioExperience } from '@/components/portfolio/PortfolioExperience';

/** What a visitor sees (the admin's data also holds hidden, future and unwritten entries), newest first. */
export const publicProjects = (items: IPortfolioExperience[], now: number): IPortfolioExperience[] =>
  items
    .filter(({ description, experience: e }) =>
      description?.trim() && e.isVisible !== false && (!e.startDate || e.startDate < now))
    .sort(({ experience: a }, { experience: b }) =>
      (b.endDate || Infinity) - (a.endDate || Infinity) || (b.startDate ?? 0) - (a.startDate ?? 0));

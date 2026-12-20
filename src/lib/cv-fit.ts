import type { IExperience, IResumeProps } from '@/lib/cv-types';

/**
 * The one-page CV's overflow ladder (reviews/ui-design.md §5): the steps that shorten the sheet, in the order they are
 * taken, each one only when the sheet before it did not fit one page. `step` n applies the first n of them. The
 * order is by cost to a reader: the least informative detail goes first, a smaller font last.
 */
export type FitStep =
  | { kind: 'education' }                          // Education: degree, school and dates only
  | { kind: 'description'; item: IExperience }     // a project without its description (oldest first)
  | { kind: 'bullets'; item: IExperience }         // a job or internship keeps one bullet (oldest first)
  | { kind: 'interests' }                          // no Interests section
  | { kind: 'font' };                              // body text one half point smaller

export const TIGHT_FONT_PT = 8.5;

/** The entries visitors see: not hidden, and (like the public loader) already started. */
const shown = (items: IExperience[] | undefined, now: number): IExperience[] =>
  (items ?? []).filter((item) => item.isVisible !== false && (!item.startDate || item.startDate < now));

const oldestFirst = (items: IExperience[]) => [...items].sort((a, b) => (a.startDate ?? 0) - (b.startDate ?? 0));

export const fitSteps = (data: IResumeProps, now: number): FitStep[] => {
  const steps: FitStep[] = [];
  if (shown(data.education, now).length) steps.push({ kind: 'education' });
  for (const item of oldestFirst(shown(data.projects, now))) {
    if (item.description?.trim()) steps.push({ kind: 'description', item });
  }
  for (const item of oldestFirst([...shown(data.jobExperience, now), ...shown(data.internships, now)])) {
    if (item.description?.trim()) steps.push({ kind: 'bullets', item });
  }
  if ((data.hobbies ?? []).some((h) => h.isVisible !== false)) steps.push({ kind: 'interests' });
  steps.push({ kind: 'font' });
  return steps;
};

/** What the first `step` steps change, for the sheet. */
export const appliedFit = (steps: FitStep[], step: number) => {
  const done = steps.slice(0, Math.max(0, step));
  return {
    compactEducation: done.some((s) => s.kind === 'education'),
    noDescription: new Set(done.flatMap((s) => (s.kind === 'description' ? [s.item] : []))),
    oneBullet: new Set(done.flatMap((s) => (s.kind === 'bullets' ? [s.item] : []))),
    noInterests: done.some((s) => s.kind === 'interests'),
    tight: done.some((s) => s.kind === 'font'),
  };
};

/** What the owner is told the one-page PDF leaves out or shrinks, in words; empty when it is complete. */
export const fitNotes = (steps: FitStep[], step: number): string[] => {
  const a = appliedFit(steps, step);
  const notes: string[] = [];
  if (a.compactEducation) notes.push('Education details');
  if (a.noDescription.size) notes.push(`${a.noDescription.size} project description${a.noDescription.size > 1 ? 's' : ''}`);
  if (a.oneBullet.size) notes.push(`bullets of ${a.oneBullet.size} older job${a.oneBullet.size > 1 ? 's' : ''}`);
  if (a.noInterests) notes.push('Interests');
  if (a.tight) notes.push(`smaller text (${TIGHT_FONT_PT} pt)`);
  return notes;
};

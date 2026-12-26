import { groupCertifications, limitBullets } from '@/lib/cv-format';
import type { IExperience, IResumeProps } from '@/lib/cv-types';

/**
 * The one-page CV's overflow ladder (reviews/ui-design.md §5): the steps that shorten the sheet, in the order they are
 * taken, each one only when the sheet before it did not fit one page. `step` n applies the first n of them. The
 * order is by cost to a reader: the least informative detail goes first, a smaller font last.
 */
export type FitStep =
  | { kind: 'certificates' }                       // an issuer's many certificates become one row with their count
  | { kind: 'education' }                          // Education: degree, school and dates only
  | { kind: 'description'; item: IExperience }     // a project without its description (oldest first)
  | { kind: 'bullets'; item: IExperience }         // a job or internship keeps one bullet (oldest first)
  | { kind: 'interests' }                          // no Interests section
  | { kind: 'font' };                              // body text one half point smaller

export const TIGHT_FONT_PT = 8.5;

/** The entries visitors see: not hidden, and (like the public loader) already started. */
const shown = (items: IExperience[] | undefined, now: number): IExperience[] =>
  (items ?? []).filter((item) => item.isVisible !== false && (!item.startDate || item.startDate < now));

// An entry without a start date is as likely current as old: it goes last.
const oldestFirst = (items: IExperience[]) =>
  [...items].sort((a, b) => (a.startDate ?? Infinity) - (b.startDate ?? Infinity));

/** Whether the sheet shows the section at all (the steps of a hidden one would change nothing). */
const sectionShown = (data: IResumeProps, name: string) =>
  ((data.resumeSections ?? []) as { name: string; isVisible: boolean }[]).some((s) => s.name === name && s.isVisible);

const hasDetail = (edu: IExperience & { grade?: string; grades?: string; topic?: string }) =>
  !!(edu.grade?.trim() || edu.grades?.trim() || edu.topic?.trim() || edu.stack?.trim() || edu.description?.trim());

export const fitSteps = (data: IResumeProps, now: number): FitStep[] => {
  const steps: FitStep[] = [];
  const certificates = (data.certifications ?? []).filter((c) => c.isVisible !== false && c.date) as (IExperience & { date: number })[];
  if (sectionShown(data, 'certifications') && groupCertifications(certificates).groups.length) steps.push({ kind: 'certificates' });
  if (sectionShown(data, 'education') && shown(data.education, now).some(hasDetail)) steps.push({ kind: 'education' });
  if (sectionShown(data, 'projects')) {
    for (const item of oldestFirst(shown(data.projects, now))) {
      if (item.description?.trim()) steps.push({ kind: 'description', item });
    }
  }
  const jobs = [
    ...(sectionShown(data, 'jobExperience') ? shown(data.jobExperience, now) : []),
    ...(sectionShown(data, 'internships') ? shown(data.internships, now) : []),
  ];
  for (const item of oldestFirst(jobs)) {
    // Only an entry with more than one bullet loses something.
    if (item.description && limitBullets(item.description, 1) !== item.description.trimEnd()) steps.push({ kind: 'bullets', item });
  }
  if (sectionShown(data, 'hobbies') && (data.hobbies ?? []).some((h) => h.isVisible !== false)) steps.push({ kind: 'interests' });
  steps.push({ kind: 'font' });
  return steps;
};

/** What the first `step` steps change, for the sheet; `keepCertificates` leaves the certificates step out. */
export const appliedFit = (steps: FitStep[], step: number, keepCertificates = false) => {
  const done = steps.slice(0, Math.max(0, step)).filter((s) => !(keepCertificates && s.kind === 'certificates'));
  return {
    groupCertificates: done.some((s) => s.kind === 'certificates'),
    compactEducation: done.some((s) => s.kind === 'education'),
    noDescription: new Set(done.flatMap((s) => (s.kind === 'description' ? [s.item] : []))),
    oneBullet: new Set(done.flatMap((s) => (s.kind === 'bullets' ? [s.item] : []))),
    noInterests: done.some((s) => s.kind === 'interests'),
    tight: done.some((s) => s.kind === 'font'),
  };
};

/** What the owner is told the one-page PDF leaves out or shrinks, in words; empty when it is complete. */
export const fitNotes = (steps: FitStep[], step: number, keepCertificates = false): string[] => {
  const a = appliedFit(steps, step, keepCertificates);
  const notes: string[] = [];
  if (a.groupCertificates) notes.push('certificate names (counted per issuer)');
  if (a.compactEducation) notes.push('Education details');
  if (a.noDescription.size) notes.push(`${a.noDescription.size} project description${a.noDescription.size > 1 ? 's' : ''}`);
  if (a.oneBullet.size) notes.push(`bullets of ${a.oneBullet.size} older ${a.oneBullet.size > 1 ? 'entries' : 'entry'}`);
  if (a.noInterests) notes.push('Interests');
  if (a.tight) notes.push(`smaller text (${TIGHT_FONT_PT} pt)`);
  return notes;
};

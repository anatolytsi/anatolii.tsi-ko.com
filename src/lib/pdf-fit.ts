import { getContentGeneration } from '@/lib/content-version';
import { processState } from '@/lib/process-state';

/**
 * How long the one-page CV came out: every render of it records its page count here, per export key (the owner's PDF
 * has the phone line). Nothing is shortened to make it fit: the admin's CV view reads this and tells the owner, who
 * chooses what stays in (`onePage` on entries and sections).
 */
type Key = 'resume:single' | 'resume:single:owner';
type Fit = { pages: number; generation: number };

const fits = () => processState('onePageFit', () => new Map<Key, Fit>());

export const recordOnePageFit = (key: Key, pages: number, generation = getContentGeneration()): void => {
  fits().set(key, { pages, generation });
};

/** The largest page count of a one-page render of the current content, or undefined if none was rendered yet. */
export const onePagePages = (): number | undefined => {
  const generation = getContentGeneration();
  const counts = [...fits().values()].filter((f) => f.generation === generation).map((f) => f.pages);
  return counts.length ? Math.max(...counts) : undefined;
};

export const resetOnePageFitForTests = (): void => fits().clear();

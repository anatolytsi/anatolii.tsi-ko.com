import { getContentGeneration } from '@/lib/content-version';
import { processState } from '@/lib/process-state';

/**
 * The one-page CV's fit (reviews/ui-design.md §5, overflow policy): every one-page render records its page count
 * here, per export key (the owner's PDF has the phone line and may fit differently). The admin's CV view reads it.
 */
type Key = 'resume:single' | 'resume:single:owner';
type Fit = { pages: number; generation: number; left: string[]; step: number };

const fits = () => processState('onePageFit', () => new Map<Key, Fit>());

/** `left`: what the shipped render leaves out or shrinks (src/lib/cv-fit.ts fitNotes), for the admin's CV view. */
export const recordOnePageFit = (key: Key, pages: number, generation = getContentGeneration(), left: string[] = [], step = 0): void => {
  fits().set(key, { pages, generation, left, step });
};

/** What the one-page PDF of the current content leaves out (from the render that took the most steps); null if no render yet. */
export const onePageLeftOut = (): string[] | null => {
  const generation = getContentGeneration();
  const current = [...fits().values()].filter((f) => f.generation === generation);
  return current.reduce<Fit | undefined>((most, f) => (!most || f.step > most.step ? f : most), undefined)?.left ?? null;
};

/** The largest page count of a one-page render of the current content, or undefined if none was rendered yet. */
export const onePagePages = (): number | undefined => {
  const generation = getContentGeneration();
  const counts = [...fits().values()].filter((f) => f.generation === generation).map((f) => f.pages);
  return counts.length ? Math.max(...counts) : undefined;
};

/**
 * The overflow policy's search: the fewest ladder steps (src/lib/cv-fit.ts) that make the render fit one page.
 * Pages only fall as more steps are taken, so a binary search over 0..steps: at most about log2(steps) + 2 renders,
 * and never more than MAX_RENDERS, nor past BUDGET_MS (all share one Chromium and one 45 s limit): then the best
 * fit found ships rather than the export failing.
 * If even every step does not fit, that render ships (the admin is warned).
 */
export const MAX_RENDERS = 8;
export const BUDGET_MS = 25_000;

export const fitOnePage = async <R extends { pages: number }>(
  render: (step: number) => Promise<R>, entries: number, budgetMs = BUDGET_MS,
): Promise<R> => {
  const started = Date.now();
  const first = await render(0);
  if (first.pages <= 1 || entries < 1) return first;
  let best = await render(entries);
  if (best.pages > 1) return best;
  let renders = 2;
  let low = 1;
  let high = entries; // the smallest step count known to fit
  while (low < high && renders < MAX_RENDERS && Date.now() - started < budgetMs) {
    renders += 1;
    const mid = Math.floor((low + high) / 2);
    const result = await render(mid);
    if (result.pages <= 1) { high = mid; best = result; } else low = mid + 1;
  }
  return best;
};

export const resetOnePageFitForTests = (): void => fits().clear();

import { getContentGeneration } from '@/lib/content-version';
import { processState } from '@/lib/process-state';

/**
 * The one-page CV's fit (reviews/ui-design.md §5, overflow policy): every one-page render records its page count
 * here, per export key (the owner's PDF has the phone line and may fit differently). The admin's CV view reads it.
 */
type Key = 'resume:single' | 'resume:single:owner';

const fits = () => processState('onePageFit', () => new Map<Key, { pages: number; generation: number }>());

export const recordOnePageFit = (key: Key, pages: number, generation = getContentGeneration()): void => {
  fits().set(key, { pages, generation });
};

/** The largest page count of a one-page render of the current content, or undefined if none was rendered yet. */
export const onePagePages = (): number | undefined => {
  const generation = getContentGeneration();
  const counts = [...fits().values()].filter((f) => f.generation === generation).map((f) => f.pages);
  return counts.length ? Math.max(...counts) : undefined;
};

/**
 * The overflow policy's search: the fewest oldest entries to trim (to one bullet each) so the render fits one page.
 * Pages only fall as more are trimmed, so a binary search over 0..entries: at most about log2(entries) + 2 renders.
 * If even trimming all of them does not fit, that render ships (the admin is warned).
 */
export const fitOnePage = async <R extends { pages: number }>(render: (trim: number) => Promise<R>, entries: number): Promise<R> => {
  const first = await render(0);
  if (first.pages <= 1 || entries < 1) return first;
  let best = await render(entries);
  if (best.pages > 1) return best;
  let low = 1;
  let high = entries; // the smallest trim known to fit
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const result = await render(mid);
    if (result.pages <= 1) { high = mid; best = result; } else low = mid + 1;
  }
  return best;
};

export const resetOnePageFitForTests = (): void => fits().clear();

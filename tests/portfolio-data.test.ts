import { describe, expect, it, vi } from 'vitest';

vi.mock('@/pages/api/portfolio/file', () => ({ getImages: vi.fn(async () => []), IMAGES_URL: '/x' }));

import { hasPublicPortfolio, loadPortfolioData } from '@/lib/portfolio-data';
import { onContentChanged } from '@/lib/content-version';

describe('loadPortfolioData', () => {
  it('reads the experience collections in parallel', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const db = {
      collection: () => ({
        find: () => {
          const cursor: any = {
            sort: () => cursor,
            limit: () => cursor,
            maxTimeMS: () => cursor,
            toArray: async () => {
              inFlight += 1;
              maxInFlight = Math.max(maxInFlight, inFlight);
              await new Promise((resolve) => setTimeout(resolve, 5));
              inFlight -= 1;
              return [];
            },
          };
          return cursor;
        },
      }),
    } as any;
    const data = await loadPortfolioData(db, { audience: 'public' });
    expect(data.portfolioExps).toEqual([]);
    // 4 collections x (current + past) reads, all started together.
    expect(maxInFlight).toBe(8);
  });
});

describe('loadPortfolioData start dates', () => {
  const pastFilters = async (audience: 'public' | 'admin') => {
    const filters: any[] = [];
    const cursor: any = { sort: () => cursor, limit: () => cursor, maxTimeMS: () => cursor, toArray: async () => [] };
    const db = { collection: () => ({ find: (filter: any) => { filters.push(filter); return cursor; } }) } as any;
    await loadPortfolioData(db, { audience });
    return filters.filter((filter) => filter.endDate?.$gt === 0);
  };

  it('hides past entries that have not started from the public only', async () => {
    const shown = await pastFilters('public');
    expect(shown).toHaveLength(4);
    for (const filter of shown) expect(filter.startDate).toEqual({ $lt: expect.any(Number) });
    for (const filter of await pastFilters('admin')) expect(filter).not.toHaveProperty('startDate');
  });
});

const ID = '0123456789abcdef01234567';

/** A db whose `expPortfolios` holds one written entry for a visible job when `written` is true. */
const fakeDb = (state: { written: boolean; reads: number; text?: string }) => ({
  collection: (name: string) => ({
    find: () => {
      const cursor: any = {
        sort: () => cursor,
        limit: () => cursor,
        maxTimeMS: () => cursor,
        toArray: async () => {
          state.reads += 1;
          if (name === 'jobExperience') return [{ _id: ID, title: 'Job', isVisible: true, startDate: 1, endDate: 2, credentialId: 'ID', issuerLink: 'https://example.com/', onePage: false }];
          if (name === 'expPortfolios') return state.written ? [{ _id: 'p1', experience: ID, description: state.text ?? 'Text' }] : [];
          return [];
        },
      };
      return cursor;
    },
  }),
}) as any;

describe('portfolio kinds', () => {
  it('tags each entry with the CV collection it comes from', async () => {
    const data = await loadPortfolioData(fakeDb({ written: true, reads: 0 }), { audience: 'public' });
    expect(data.portfolioExps[0].experience).not.toHaveProperty('credentialId');
    expect(data.portfolioExps[0].experience).not.toHaveProperty('issuerLink');
    expect(data.portfolioExps[0].experience).not.toHaveProperty('onePage');
    // The fake answers the current and the past query alike, so the job comes twice.
    expect(data.portfolioExps.map((p: any) => p.kind)).toEqual(['job', 'job']);
  });
});

describe('hasPublicPortfolio', () => {
  it('caches the answer until the content changes, sharing one read', async () => {
    onContentChanged();
    const state = { written: false, reads: 0 };
    const db = fakeDb(state);
    const [a, b] = await Promise.all([hasPublicPortfolio(db), hasPublicPortfolio(db)]);
    expect([a, b]).toEqual([false, false]);
    const reads = state.reads;
    expect(reads).toBeGreaterThan(0);

    state.written = true;
    expect(await hasPublicPortfolio(db)).toBe(false); // cached
    expect(state.reads).toBe(reads);

    onContentChanged();
    expect(await hasPublicPortfolio(db)).toBe(true);
    expect(state.reads).toBe(reads * 2);
  });

  it('agrees with the page: a blank write-up is not a project', async () => {
    onContentChanged();
    expect(await hasPublicPortfolio(fakeDb({ written: true, reads: 0, text: '  \n ' }))).toBe(false);
  });

  it('does not hand a caller on newer content an older pending read', async () => {
    onContentChanged();
    const older = hasPublicPortfolio(fakeDb({ written: false, reads: 0 }));
    onContentChanged();
    const newer = hasPublicPortfolio(fakeDb({ written: true, reads: 0 }));
    expect(await Promise.all([older, newer])).toEqual([false, true]);
  });
});

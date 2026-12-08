import { describe, expect, it, vi } from 'vitest';

vi.mock('@/pages/api/portfolio/file', () => ({ getImages: vi.fn(async () => []), IMAGES_URL: '/x' }));

import { loadPortfolioData } from '@/lib/portfolio-data';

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

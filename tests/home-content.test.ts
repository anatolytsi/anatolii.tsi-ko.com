import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_HOME_CONTENT } from '@/content/home';
import { loadHomeContent } from '@/lib/home-content';

const cards = [
  { _id: 'c', title: 'Third', order: 3, isVisible: true },
  { _id: 'h', title: 'Hidden', order: 2, isVisible: false },
  { _id: 'a', title: 'First', order: 1, isVisible: true },
];
// The fake ignores the filter, so the loader's own check on visibility is what is tested.
const fakeDb = (record: unknown) => {
  const find = vi.fn(() => ({ limit: () => ({ maxTimeMS: () => ({ toArray: async () => cards }) }) }));
  return { find, db: { collection: () => ({ findOne: async () => record, find }) } as any };
};
const titles = async (record: unknown, audience: 'public' | 'admin') =>
  (await loadHomeContent(fakeDb(record).db, { audience })).cards.map((card) => card.title);

describe('loadHomeContent', () => {
  it('shows the defaults and ignores stored cards while nothing is saved', async () => {
    const { db, find } = fakeDb(null);
    expect(await loadHomeContent(db, { audience: 'admin' })).toEqual(DEFAULT_HOME_CONTENT);
    expect(find).not.toHaveBeenCalled();
  });

  it('gives visitors the visible cards in order', async () => {
    const { db, find } = fakeDb({ _id: 'x', intro: 'Stored' });
    const content = await loadHomeContent(db, { audience: 'public' });
    expect(content.intro).toBe('Stored');
    expect(content.headline).toBe(DEFAULT_HOME_CONTENT.headline); // saved before the headline existed
    expect(content.techLine).toBe('');
    expect(content.cards.map((card) => card.title)).toEqual(['First', 'Third']);
    expect(content.cards[0]).toMatchObject({ place: '', text: '', photoSrc: '' });
    expect(find).toHaveBeenCalledWith({ isVisible: true });
  });

  it('gives the admin all cards in order', async () => {
    expect(await titles({ _id: 'x' }, 'admin')).toEqual(['First', 'Hidden', 'Third']);
  });
});

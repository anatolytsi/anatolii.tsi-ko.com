import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ session: vi.fn(), calls: [] as string[], broken: false }));

const hiddenCard = { _id: 'h', title: 'Hidden card', order: 2, isVisible: false };
const stored: Record<string, any[]> = {
  homeContent: [{ _id: 'x', intro: 'Stored intro' }],
  homeCards: [{ _id: 'a', title: 'Shown card', order: 1, isVisible: true }, hiddenCard],
};

vi.mock('next-auth', () => ({ getServerSession: h.session }));
vi.mock('@/lib/auth-options', () => ({ getAuthOptions: () => ({}) }));
vi.mock('@/lib/mongodb', () => ({
  getDb: async () => ({
    collection: (name: string) => ({
      findOne: async () => {
        h.calls.push(name);
        if (h.broken) throw new Error('query failed');
        return stored[name]?.[0] ?? null;
      },
      find: () => ({ limit: () => ({ maxTimeMS: () => ({ toArray: async () => stored[name] ?? [] }) }) }),
    }),
  }),
}));
vi.mock('@/lib/resume-data', () => ({ loadResumeData: vi.fn(async () => ({ personalInfo: {} })) }));
vi.mock('@/lib/portfolio-data', () => ({ hasPublicPortfolio: async () => false }));
vi.mock('@/lib/og-image', () => ({ ogPreview: async () => null }));

import { getServerSideProps } from '@/pages/index';
import { loadResumeData } from '@/lib/resume-data';
import { DEFAULT_HOME_CONTENT } from '@/content/home';

const context = () => ({ req: {}, res: { setHeader: vi.fn(), statusCode: 200 } }) as any;
const session = (role: string) => ({ user: { name: 'n', role }, expires: '2099-01-01' });

beforeEach(() => { vi.clearAllMocks(); h.calls.length = 0; h.broken = false; });

describe('home page props', () => {
  it.each([['an anonymous visitor', null], ['a signed-in non-admin', session('user')]])(
    'never gives %s hidden cards', async (_, value) => {
      h.session.mockResolvedValue(value);
      const { props } = await getServerSideProps(context()) as any;
      expect(props.home.cards.map((card: any) => card.title)).toEqual(['Shown card']);
      expect(JSON.stringify(props)).not.toContain('Hidden card');
      expect(props.isAdmin).toBeUndefined();
    });

  it('gives the admin every card, decided before the DB is read, with public CV data and no caching', async () => {
    h.session.mockImplementation(async () => { expect(h.calls).toEqual([]); return session('admin'); });
    const ctx = context();
    const { props } = await getServerSideProps(ctx) as any;
    expect(props.home.cards).toHaveLength(2);
    expect(props.isAdmin).toBe(true);
    expect(loadResumeData).toHaveBeenCalledWith(expect.anything(), { audience: 'public' });
    expect(ctx.res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });

  it('offers no editor when the stored content cannot be read', async () => {
    h.broken = true;
    h.session.mockResolvedValue(session('admin'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    const { props } = await getServerSideProps(context()) as any;
    expect(props.home.cards).toHaveLength(DEFAULT_HOME_CONTENT.cards.length);
    expect(props.isAdmin).toBeUndefined();
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const getServerSession = vi.fn();
const loadResumeData = vi.fn();
vi.mock('next-auth', () => ({ getServerSession: (...args: unknown[]) => getServerSession(...args) }));
vi.mock('@/lib/auth-options', () => ({ getAuthOptions: () => ({}) }));
vi.mock('@/lib/mongodb', () => ({ getDb: async () => ({}) }));
vi.mock('@/lib/resume-data', () => ({ loadResumeData: (...args: unknown[]) => loadResumeData(...args) }));
vi.mock('@/lib/portfolio-data', () => ({
  hasPublicPortfolio: async () => true,
  loadPortfolioData: async () => ({ portfolioExps: [] }),
}));

import { pageSession } from '@/lib/page-session';
import { getServerSideProps as home } from '@/pages/index';
import { getServerSideProps as portfolio } from '@/pages/portfolio';
import { getServerSideProps as resume } from '@/pages/resume';

// What getServerSession returns for the admin: `image` is present and undefined, which page props cannot hold.
const admin = {
  user: { name: 'Sample Admin', email: 'admin@example.com', image: undefined, role: 'admin' },
  expires: '2026-12-10T20:00:00.000Z',
};
const serialisable = {
  user: { name: 'Sample Admin', email: 'admin@example.com', role: 'admin' },
  expires: '2026-12-10T20:00:00.000Z',
};

const run = async (page: (context: any) => Promise<{ props: any }>) => {
  const headers: Record<string, string> = {};
  const res = { statusCode: 200, setHeader: (name: string, value: string) => { headers[name] = value; } };
  const { props } = await page({ req: {}, res });
  return { props, headers };
};

beforeEach(() => {
  getServerSession.mockReset();
  loadResumeData.mockReset();
  loadResumeData.mockResolvedValue({});
});

describe('pageSession', () => {
  it('is null without a signed-in user', () => {
    expect(pageSession(null)).toBeNull();
    expect(pageSession({ expires: admin.expires })).toBeNull();
  });
  it('has no undefined values', () => {
    expect(pageSession(admin as any)).toStrictEqual(serialisable);
    expect(pageSession({ user: { role: 'admin' }, expires: admin.expires } as any))
      .toStrictEqual({ user: { name: null, role: 'admin' }, expires: admin.expires });
  });
});

describe.each([['/', home], ['/resume', resume], ['/portfolio', portfolio]] as const)('session prop of %s', (_path, page) => {
  it('is null for an anonymous visitor, with no private cache header', async () => {
    getServerSession.mockResolvedValue(null);
    const { props, headers } = await run(page);
    expect(props.session).toBeNull();
    expect(headers['Cache-Control']).toBeUndefined();
  });

  it('is the session for the admin, never cacheable', async () => {
    getServerSession.mockResolvedValue(admin);
    const { props, headers } = await run(page);
    expect(props.session).toStrictEqual(serialisable);
    expect(headers['Cache-Control']).toBe('private, no-store');
  });
});

describe('home', () => {
  it('keeps the public audience for the admin', async () => {
    getServerSession.mockResolvedValue(admin);
    await run(home);
    expect(loadResumeData).toHaveBeenCalledWith({}, { audience: 'public' });
  });

  it('still renders, without a session prop, when the session cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    getServerSession.mockRejectedValue(new Error('no secret'));
    const { props } = await run(home);
    expect(props.data).toEqual({});
    expect('session' in props).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GetServerSidePropsContext } from 'next';

const session = vi.hoisted(() => ({ current: null as null | { user: { role: string } } }));
const render = vi.hoisted(() => vi.fn(async (singlePage: boolean, forOwner: boolean) =>
  Buffer.from(`pdf single=${singlePage} owner=${forOwner}`)));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(async (_req: unknown, res: { setHeader: (n: string, v: string) => void }) => {
    res.setHeader('Set-Cookie', 'next-auth.session-token=; Max-Age=0');   // what next-auth does for a stale cookie
    return session.current;
  }),
}));
vi.mock('@/lib/auth-options', () => ({ getAuthOptions: () => ({}) }));
vi.mock('@/lib/page-exports', () => ({ renderResumePdf: render }));

import { sendResumePdf } from '@/lib/resume-pdf';
import { resetExportServiceForTests } from '@/lib/export-service';

const call = async (singlePage = false) => {
  const headers: Record<string, string> = {};
  let body = '';
  const res = {
    statusCode: 200,
    setHeader: (name: string, value: string) => { headers[name.toLowerCase()] = value; },
    removeHeader: (name: string) => { delete headers[name.toLowerCase()]; },
    end: (chunk?: Buffer | string) => { body = chunk ? chunk.toString() : ''; },
  };
  const req = { headers: {}, socket: { remoteAddress: '203.0.113.7' } };
  await sendResumePdf({ req, res, query: {} } as unknown as GetServerSidePropsContext, singlePage);
  return { status: res.statusCode, headers, body };
};

describe('sendResumePdf', () => {
  beforeEach(() => {
    resetExportServiceForTests();
    render.mockClear();
    session.current = null;
  });

  it('serves anonymous visitors the public, cacheable export without contact details', async () => {
    const r = await call();
    expect(r.status).toBe(200);
    expect(r.body).toBe('pdf single=false owner=false');
    expect(render).toHaveBeenCalledWith(false, false);
    expect(r.headers['cache-control']).toBe('public, max-age=300');
    expect(r.headers['vary']).toBe('Cookie');
    expect(r.headers['set-cookie']).toBeUndefined();
  });

  it('serves the admin the owner export, never stored by caches', async () => {
    session.current = { user: { role: 'admin' } };
    const r = await call(true);
    expect(r.body).toBe('pdf single=true owner=true');
    expect(render).toHaveBeenCalledWith(true, true);
    expect(r.headers['cache-control']).toBe('private, no-store');
  });

  it('never hands the cached owner export to an anonymous visitor', async () => {
    session.current = { user: { role: 'admin' } };
    expect((await call()).body).toBe('pdf single=false owner=true');
    session.current = null;
    expect((await call()).body).toBe('pdf single=false owner=false');
    expect(render).toHaveBeenCalledTimes(2);
  });

  it('treats a non-admin session like an anonymous visitor', async () => {
    session.current = { user: { role: 'user' } };
    expect((await call()).body).toBe('pdf single=false owner=false');
  });
});

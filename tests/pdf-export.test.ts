import { beforeEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ current: null as null | { user: { role: string } } }));
const renderPortfolio = vi.hoisted(() => vi.fn(async () => Buffer.from('portfolio pdf')));
const render = vi.hoisted(() => vi.fn(async (singlePage: boolean, forOwner: boolean) =>
  Buffer.from(`pdf single=${singlePage} owner=${forOwner}`)));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(async (_req: unknown, res: { setHeader: (n: string, v: string) => void }) => {
    res.setHeader('Set-Cookie', 'next-auth.session-token=; Max-Age=0');   // what next-auth does for a stale cookie
    return session.current;
  }),
}));
vi.mock('@/lib/auth-options', () => ({ getAuthOptions: () => ({}) }));
vi.mock('@/lib/page-exports', () => ({ renderResumePdf: render, renderPortfolioPdf: renderPortfolio }));

import resumeRoute from '@/pages/api/export/resume';
import portfolioRoute from '@/pages/api/export/portfolio';
import { resetExportServiceForTests } from '@/lib/export-service';

let ipCounter = 0;
const invoke = async (route: (req: any, res: any) => Promise<unknown>, { query = {}, method = 'GET', ip }: { query?: Record<string, string>; method?: string; ip?: string } = {}) => {
  const headers: Record<string, string> = {};
  let body = '';
  const res: any = {
    statusCode: 200,
    headersSent: false,
    writableEnded: false,
    setHeader: (name: string, value: string) => { headers[name.toLowerCase()] = value; return res; },
    removeHeader: (name: string) => { delete headers[name.toLowerCase()]; },
    status: (code: number) => { res.statusCode = code; return res; },
    json: (value: unknown) => { body = JSON.stringify(value); res.headersSent = true; res.writableEnded = true; return res; },
    end: (chunk?: Buffer | string) => { body = chunk ? chunk.toString() : ''; res.headersSent = true; res.writableEnded = true; },
  };
  const req = { method, query, headers: {}, socket: { remoteAddress: ip ?? `203.0.113.${++ipCounter}` } };
  await route(req, res);
  return { status: res.statusCode, headers, body };
};
const call = (singlePage = false) => invoke(resumeRoute, { query: singlePage ? { singlePage: 'true' } : {} });

describe('GET /api/export/resume', () => {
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

  it('answers HEAD like GET, keeping the owner export uncacheable', async () => {
    session.current = { user: { role: 'admin' } };
    const r = await invoke(resumeRoute, { method: 'HEAD', query: { singlePage: 'true' } });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(render).toHaveBeenCalledWith(true, true);
  });

  it('allows only GET and HEAD', async () => {
    const r = await invoke(resumeRoute, { method: 'POST' });
    expect(r.status).toBe(405);
    expect(r.headers['allow']).toBe('GET, HEAD');
    expect(render).not.toHaveBeenCalled();
  });
});

describe('GET /api/export/portfolio', () => {
  beforeEach(() => {
    resetExportServiceForTests();
    renderPortfolio.mockClear();
  });

  it('serves the public, cacheable portfolio export', async () => {
    const r = await invoke(portfolioRoute);
    expect(r.status).toBe(200);
    expect(r.body).toBe('portfolio pdf');
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['content-disposition']).toMatch(/^attachment; filename="\d{8}_Tsirkunenko_Portfolio\.pdf"$/);
    expect(r.headers['cache-control']).toBe('public, max-age=300');
  });

  it('rate-limits uncached renders per client but serves cached exports freely', async () => {
    const ip = '198.51.100.9';
    for (let i = 0; i < 3; i += 1) {
      resetExportServiceForTests();
      expect((await invoke(portfolioRoute, { ip })).status).toBe(200);
    }
    resetExportServiceForTests();
    const limited = await invoke(portfolioRoute, { ip });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBe('60');
    await invoke(portfolioRoute, { ip: '198.51.100.10' });   // another client fills the cache
    expect((await invoke(portfolioRoute, { ip })).status).toBe(200);
  });

  it('answers HEAD like GET', async () => {
    const r = await invoke(portfolioRoute, { method: 'HEAD' });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
  });

  it('allows only GET and HEAD', async () => {
    const r = await invoke(portfolioRoute, { method: 'POST' });
    expect(r.status).toBe(405);
    expect(r.headers['allow']).toBe('GET, HEAD');
    expect(renderPortfolio).not.toHaveBeenCalled();
  });
});

describe('PDF URLs (next.config.js)', () => {
  const config = require('../next.config.js');

  it('serves the PDFs at public URLs outside /api/', async () => {
    const rewrites = await config.rewrites();
    expect(rewrites).toEqual(expect.arrayContaining([
      { source: '/resume.pdf', destination: '/api/export/resume' },
      { source: '/resume-single-page.pdf', destination: '/api/export/resume?singlePage=true' },
      { source: '/portfolio.pdf', destination: '/api/export/portfolio' },
    ]));
  });

  it('redirects the old ?pdf=true URLs, the one-page résumé before the full one', async () => {
    const redirects = await config.redirects();
    const resume = redirects.filter((r: any) => r.source === '/resume');
    expect(resume.map((r: any) => r.destination)).toEqual(['/resume-single-page.pdf', '/resume.pdf']);
    expect(resume[0].has).toEqual(expect.arrayContaining([{ type: 'query', key: 'singlePage', value: 'true' }]));
    expect(redirects).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: '/portfolio', destination: '/portfolio.pdf', permanent: false }),
    ]));
  });
});

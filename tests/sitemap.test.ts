import { beforeEach, describe, expect, it, vi } from 'vitest';

const hasPublicPortfolio = vi.fn();
vi.mock('@/lib/mongodb', () => ({ getDb: async () => ({}) }));
vi.mock('@/lib/portfolio-data', () => ({ hasPublicPortfolio: (...args: unknown[]) => hasPublicPortfolio(...args) }));

import handler from '@/pages/api/sitemap';

const render = async (method = 'GET') => {
  const res: any = { headers: {} as Record<string, string>, setHeader(k: string, v: string) { this.headers[k] = v; },
    status(c: number) { this.code = c; return this; }, json(b: unknown) { this.body = b; this.writableEnded = true; },
    end(b: string) { this.body = b; this.writableEnded = true; } };
  await handler({ method } as any, res);
  return res as { body: string; code: number; headers: Record<string, string> };
};

describe('sitemap', () => {
  beforeEach(() => { hasPublicPortfolio.mockReset(); }); // no return: vitest would call a returned function as cleanup

  it('leaves the portfolio out while no project is written up', async () => {
    hasPublicPortfolio.mockResolvedValue(false);
    const { body, code } = await render();
    expect(code).toBe(200);
    expect(body).toContain('/resume</loc>');
    expect(body).not.toContain('/portfolio');
  });

  it('lists the portfolio once a project is written up', async () => {
    hasPublicPortfolio.mockResolvedValue(true);
    expect(((await render()).body)).toContain('/portfolio</loc>');
  });

  it('still answers when the database is down, without the portfolio', async () => {
    hasPublicPortfolio.mockRejectedValue(new Error('down'));
    const { body } = await render();
    expect(body).toContain('/resume</loc>');
    expect(body).not.toContain('/portfolio');
  });

  it('answers GET and HEAD only: other methods get 405 with Allow, before any lookup', async () => {
    const { code, headers } = await render('POST');
    expect(code).toBe(405);
    expect(headers.Allow).toBe('GET, HEAD');
    expect(hasPublicPortfolio).not.toHaveBeenCalled();
  });

  it('answers HEAD like GET, for monitors', async () => {
    hasPublicPortfolio.mockResolvedValue(false);
    expect((await render('HEAD')).code).toBe(200);
  });

  it('claims no last-modified time it does not know', async () => {
    hasPublicPortfolio.mockResolvedValue(false);
    expect((await render()).body).not.toContain('<lastmod>');
  });
});

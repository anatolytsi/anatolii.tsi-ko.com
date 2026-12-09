import { beforeEach, describe, expect, it, vi } from 'vitest';

const hasPublicPortfolio = vi.fn();
vi.mock('@/lib/mongodb', () => ({ getDb: async () => ({}) }));
vi.mock('@/lib/portfolio-data', () => ({ hasPublicPortfolio: (...args: unknown[]) => hasPublicPortfolio(...args) }));

import handler from '@/pages/api/sitemap';

const render = async () => {
  const res: any = { headers: {} as Record<string, string>, setHeader(k: string, v: string) { this.headers[k] = v; }, status(c: number) { this.code = c; }, end(b: string) { this.body = b; } };
  await handler({} as any, res);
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
});

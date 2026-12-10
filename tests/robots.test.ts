import { afterEach, describe, expect, it, vi } from 'vitest';

import handler from '@/pages/api/robots';
import nextConfig from '../next.config.js';

const render = async (method = 'GET') => {
  const res: any = { headers: {} as Record<string, string>, setHeader(k: string, v: string) { this.headers[k] = v; },
    status(c: number) { this.code = c; return this; }, json(b: unknown) { this.body = b; this.writableEnded = true; },
    end(b: string) { this.body = b; this.writableEnded = true; } };
  await handler({ method } as any, res);
  return res as { body: string; code: number; headers: Record<string, string> };
};

describe('robots.txt', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('is served at /robots.txt by the route', async () => {
    expect(await nextConfig.rewrites!()).toContainEqual({ source: '/robots.txt', destination: '/api/robots' });
  });

  it('keeps the crawl rules and points to the sitemap of this deployment', async () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://test.example.com/');
    const { body, code, headers } = await render();
    expect(code).toBe(200);
    expect(headers['Content-Type']).toMatch(/^text\/plain/);
    expect(body.split('\n').filter((line) => line && !line.startsWith('#'))).toEqual([
      'User-agent: *',
      'Allow: /api/resume/file/',
      'Allow: /api/resume/og/',
      'Disallow: /account/*',
      'Disallow: /api/*',
      'Allow: /',
      'Sitemap: https://test.example.com/sitemap.xml',
    ]);
  });

  it('does not block crawling on a noindex deployment, so the header can be seen', async () => {
    vi.stubEnv('SITE_NOINDEX', '1');
    expect((await render()).body).not.toMatch(/^Disallow: \/$/m);
  });

  it('falls back to the default origin when NEXTAUTH_URL is unset', async () => {
    vi.stubEnv('NEXTAUTH_URL', undefined);
    expect((await render()).body).toContain('Sitemap: https://anatolii.tsi-ko.com/sitemap.xml');
  });

  it('answers HEAD like GET', async () => {
    expect((await render('HEAD')).code).toBe(200);
  });

  it('answers other methods with 405 and Allow', async () => {
    const { code, headers } = await render('POST');
    expect(code).toBe(405);
    expect(headers.Allow).toBe('GET, HEAD');
  });
});

import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

const robotsTag = async (path: string) =>
  (await proxy(new NextRequest(`http://localhost${path}`), {} as any)).headers.get('x-robots-tag');

const paths = ['/', '/resume.pdf', '/api/health', '/robots.txt', '/_next/image'];

describe('SITE_NOINDEX', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('marks every proxied response noindex when set to 1', async () => {
    vi.stubEnv('SITE_NOINDEX', '1');
    for (const path of paths) expect(await robotsTag(path), path).toBe('noindex, nofollow');
  });

  it.each([undefined, '', '0', 'true'])('adds no header when the value is %j', async (value) => {
    vi.stubEnv('SITE_NOINDEX', value);
    for (const path of paths) expect(await robotsTag(path), path).toBeNull();
  });
});

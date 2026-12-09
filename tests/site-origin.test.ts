import { afterEach, describe, expect, it } from 'vitest';
import { siteOrigin } from '@/lib/site-origin';

const original = process.env.NEXTAUTH_URL;
afterEach(() => { if (original === undefined) delete process.env.NEXTAUTH_URL; else process.env.NEXTAUTH_URL = original; });

describe('siteOrigin', () => {
  it('is the origin of NEXTAUTH_URL, without path or trailing slash', () => {
    process.env.NEXTAUTH_URL = 'https://example.com/some/path/';
    expect(siteOrigin()).toBe('https://example.com');
  });
  it('is empty when unset or not a URL', () => {
    delete process.env.NEXTAUTH_URL;
    expect(siteOrigin()).toBe('');
    process.env.NEXTAUTH_URL = 'not a url';
    expect(siteOrigin()).toBe('');
  });
});

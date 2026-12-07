import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetTrustedProxiesForTests } from '@/lib/client-ip';
import { allowRequestWithinLimit, resetRateLimitsForTests } from '@/lib/request-rate-limit';

const req = (remote: string, headers: Record<string, string> = {}) => ({ socket: { remoteAddress: remote }, headers }) as never;

beforeEach(resetRateLimitsForTests);
afterEach(() => {
  delete process.env.TRUSTED_PROXY_IPS;
  resetTrustedProxiesForTests();
});

describe('allowRequestWithinLimit', () => {
  it('enforces the limit per key', () => {
    expect(allowRequestWithinLimit(req('1.1.1.1'), 'a', 2, 60_000)).toBe(true);
    expect(allowRequestWithinLimit(req('1.1.1.1'), 'a', 2, 60_000)).toBe(true);
    expect(allowRequestWithinLimit(req('1.1.1.1'), 'a', 2, 60_000)).toBe(false);
    expect(allowRequestWithinLimit(req('2.2.2.2'), 'a', 2, 60_000)).toBe(true);
  });
  it('separates visitors behind a trusted proxy', () => {
    process.env.TRUSTED_PROXY_IPS = '172.18.0.0/16';
    resetTrustedProxiesForTests();
    expect(allowRequestWithinLimit(req('172.18.0.2', { 'x-real-ip': '203.0.113.1' }), 'a', 1, 60_000)).toBe(true);
    expect(allowRequestWithinLimit(req('172.18.0.2', { 'x-real-ip': '203.0.113.1' }), 'a', 1, 60_000)).toBe(false);
    expect(allowRequestWithinLimit(req('172.18.0.2', { 'x-real-ip': '203.0.113.2' }), 'a', 1, 60_000)).toBe(true);
  });
  it('does not deny a new key when the bucket map is full', () => {
    for (let i = 0; i < 10_000; i++) allowRequestWithinLimit(req('9.9.9.9'), `n${i}`, 5, 60_000);
    expect(allowRequestWithinLimit(req('8.8.8.8'), 'fresh', 5, 60_000)).toBe(true);
  });
});

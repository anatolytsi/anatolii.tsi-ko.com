import { afterEach, describe, expect, it } from 'vitest';
import { getClientIp, rateLimitKey, resetTrustedProxiesForTests } from '@/lib/client-ip';

const req = (remote: string | undefined, headers: Record<string, string> = {}) => ({ socket: { remoteAddress: remote }, headers });

afterEach(() => {
  delete process.env.TRUSTED_PROXY_IPS;
  resetTrustedProxiesForTests();
});

describe('getClientIp', () => {
  it('ignores x-real-ip when no proxies are trusted', () => {
    expect(getClientIp(req('10.0.0.1', { 'x-real-ip': '203.0.113.9' }))).toBe('10.0.0.1');
  });
  it('uses x-real-ip from a trusted CIDR proxy (IPv4-mapped socket)', () => {
    process.env.TRUSTED_PROXY_IPS = '172.18.0.0/16';
    resetTrustedProxiesForTests();
    expect(getClientIp(req('::ffff:172.18.0.5', { 'x-real-ip': '203.0.113.9' }))).toBe('203.0.113.9');
  });
  it('ignores the header from an untrusted socket', () => {
    process.env.TRUSTED_PROXY_IPS = '172.18.0.0/16';
    resetTrustedProxiesForTests();
    expect(getClientIp(req('198.51.100.1', { 'x-real-ip': '203.0.113.9' }))).toBe('198.51.100.1');
  });
  it('ignores an invalid header', () => {
    process.env.TRUSTED_PROXY_IPS = '172.18.0.0/16';
    resetTrustedProxiesForTests();
    expect(getClientIp(req('172.18.0.5', { 'x-real-ip': 'not-an-ip' }))).toBe('172.18.0.5');
  });
  it('never reads x-forwarded-for', () => {
    process.env.TRUSTED_PROXY_IPS = '172.18.0.0/16';
    resetTrustedProxiesForTests();
    expect(getClientIp(req('172.18.0.5', { 'x-forwarded-for': '203.0.113.9' }))).toBe('172.18.0.5');
  });
  it('falls back to unknown', () => {
    expect(getClientIp(req(undefined))).toBe('unknown');
  });
});

describe('rateLimitKey', () => {
  it('keys IPv6 by /64', () => {
    expect(rateLimitKey('2001:db8:1:2:aaaa::1')).toBe(rateLimitKey('2001:db8:1:2:bbbb:cccc:dddd:eeee'));
    expect(rateLimitKey('2001:db8:1:3::1')).not.toBe(rateLimitKey('2001:db8:1:2::1'));
  });
  it('keeps IPv4 and unknown', () => {
    expect(rateLimitKey('1.2.3.4')).toBe('1.2.3.4');
    expect(rateLimitKey('unknown')).toBe('unknown');
  });
});

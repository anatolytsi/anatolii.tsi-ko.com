import crypto from 'crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const salt = crypto.randomBytes(16);
const hash = crypto.scryptSync('correct horse', salt, 64, { N: 2 ** 14, r: 8, p: 1 });
const verifier = `scrypt$${2 ** 14}$8$1$${salt.toString('hex')}$${hash.toString('hex')}`;

vi.mock('@/lib/runtime-secrets', () => ({
  readRuntimeSecret: (name: string) => ({ AUTH_SECRET: 'test-secret', USER_USERNAME: 'admin', USER_PASSWORD_HASH: verifier })[name] ?? '',
}));

import { getAuthOptions, hashStartsForTests, resetLoginThrottleForTests, verifyPassword } from '@/lib/auth-options';
import { runWithRequestContext } from '@/lib/request-context';

type Authorize = (c: Record<string, string>, r: unknown) => Promise<unknown>;
const authorize = (getAuthOptions().providers[0] as unknown as { options: { authorize: Authorize } }).options.authorize;
const login = (ip: string, password: string, username = 'admin') =>
  runWithRequestContext({ clientIp: ip }, () => authorize({ username, password }, {}));

beforeEach(() => {
  process.env.USER_FULL_NAME = 'Test User';
  process.env.USER_EMAIL = 'test@example.com';
  resetLoginThrottleForTests();
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

describe('verifyPassword', () => {
  it('accepts the right password', async () => expect(await verifyPassword('correct horse', verifier)).toBe(true));
  it('rejects a wrong password', async () => expect(await verifyPassword('nope', verifier)).toBe(false));
  it('rejects malformed verifiers', async () => {
    expect(await verifyPassword('x', 'garbage')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$1$1$1$aa$bb')).toBe(false);
  });
});

describe('authorize throttling', () => {
  it('blocks one IP after 5 failures without hashing, while another IP still logs in', async () => {
    for (let i = 0; i < 5; i++) expect(await login('203.0.113.1', 'bad')).toBeNull();
    const before = hashStartsForTests();
    expect(await login('203.0.113.1', 'correct horse')).toBeNull();
    expect(hashStartsForTests()).toBe(before);
    expect(await login('203.0.113.2', 'correct horse')).toMatchObject({ email: 'test@example.com' });
    expect(hashStartsForTests()).toBe(before + 1);
  });
  it('limits parallel attempts from one key to one hash and at most 5 failures', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => login('203.0.113.5', 'bad')));
    expect(results.every((r) => r === null)).toBe(true);
    expect(hashStartsForTests()).toBe(1);
    for (let i = 0; i < 10; i++) await login('203.0.113.5', 'bad');
    expect(hashStartsForTests()).toBe(5);
  });
  it('a key at its limit does not consume global starts', async () => {
    for (let i = 0; i < 5; i++) await login('203.0.113.6', 'bad');
    const before = hashStartsForTests();
    for (let i = 0; i < 20; i++) await login('203.0.113.6', 'bad');
    expect(hashStartsForTests()).toBe(before);
  });
  it('emits the throttled audit line once per window', async () => {
    for (let i = 0; i < 5; i++) await login('203.0.113.7', 'bad');
    const log = vi.mocked(console.log);
    log.mockClear();
    for (let i = 0; i < 10; i++) await login('203.0.113.7', 'bad');
    const throttled = log.mock.calls.filter((c) => String(c[0]).includes('login-throttled'));
    expect(throttled).toHaveLength(1);
  });
  it('success clears the counter', async () => {
    for (let i = 0; i < 4; i++) await login('203.0.113.3', 'bad');
    expect(await login('203.0.113.3', 'correct horse')).not.toBeNull();
    for (let i = 0; i < 4; i++) await login('203.0.113.3', 'bad');
    expect(await login('203.0.113.3', 'correct horse')).not.toBeNull();
  });
  it('rejects a wrong username even with the right password, and works without context', async () => {
    expect(await login('203.0.113.4', 'correct horse', 'other')).toBeNull();
    expect(await authorize({ username: 'admin', password: 'correct horse' }, {})).not.toBeNull();
  });
});

describe('pages', () => {
  it('sends sign-in and errors to the own sign-in page', () => {
    expect(getAuthOptions().pages).toEqual({ signIn: '/account/login', error: '/account/login' });
  });
});

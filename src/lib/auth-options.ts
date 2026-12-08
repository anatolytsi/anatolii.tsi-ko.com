import type { AuthOptions, Session, User } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { JWT } from "next-auth/jwt";
import { Role } from "@/lib/roles";
import { createHash, scrypt, timingSafeEqual } from 'crypto';
import { readRuntimeSecret } from '@/lib/runtime-secrets';
import { processState } from '@/lib/process-state';
import { auditLog } from '@/lib/audit-log';
import { rateLimitKey } from '@/lib/client-ip';
import { getRequestContext } from '@/lib/request-context';

const MAX_FAILURES_PER_KEY = 5;
const FAILURE_WINDOW_MS = 15 * 60_000;
const MAX_HASH_STARTS_PER_MINUTE = 60;
const MAX_WAITING = 5;
const MAX_TRACKED_KEYS = 10_000;

type Throttle = {
  failures: Map<string, number[]>;
  pending: Map<string, number>;
  lastThrottleLog: Map<string, number>;
  lastGlobalLog: number;
  hashStarts: number[];
  running: boolean;
  waiters: Array<() => void>;
};
const throttle = () => processState<Throttle>('loginThrottle', () => ({
  failures: new Map(), pending: new Map(), lastThrottleLog: new Map(), lastGlobalLog: 0,
  hashStarts: [], running: false, waiters: [],
}));

/** Number of hash attempts started in the last minute (exposed for tests). */
export const hashStartsForTests = () => throttle().hashStarts.length;

export const resetLoginThrottleForTests = () => {
  const t = throttle();
  t.failures.clear();
  t.pending.clear();
  t.lastThrottleLog.clear();
  t.lastGlobalLog = 0;
  t.hashStarts.length = 0;
  t.running = false;
  t.waiters.length = 0;
};

const recentFailures = (key: string, now: number): number[] => {
  const list = (throttle().failures.get(key) || []).filter((ts) => ts > now - FAILURE_WINDOW_MS);
  if (list.length) throttle().failures.set(key, list);
  else throttle().failures.delete(key);
  return list;
};

const recordFailure = (key: string, now: number) => {
  const { failures } = throttle();
  const list = recentFailures(key, now);
  list.push(now);
  if (!failures.has(key) && failures.size >= MAX_TRACKED_KEYS) {
    const oldest = failures.keys().next().value;
    if (oldest !== undefined) {
      failures.delete(oldest);
      throttle().lastThrottleLog.delete(oldest);
    }
  }
  failures.set(key, list);
};

/** Runs fn with at most one concurrent execution and a bounded queue; null when the queue is full. */
const withHashSlot = async <T>(fn: () => Promise<T>): Promise<T | null> => {
  const t = throttle();
  if (t.running) {
    if (t.waiters.length >= MAX_WAITING) return null;
    await new Promise<void>((resolve) => t.waiters.push(resolve));
  } else {
    t.running = true;
  }
  try {
    return await fn();
  } finally {
    const next = t.waiters.shift();
    if (next) next();
    else t.running = false;
  }
};

const scryptAsync = (password: string, salt: Buffer, keylen: number, options: { N: number; r: number; p: number; maxmem: number }) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, keylen, options, (err, key) => (err ? reject(err) : resolve(key)));
  });

const sha256 = (value: string) => createHash('sha256').update(value).digest();

export const verifyPassword = async (password: unknown, encodedHash: string): Promise<boolean> => {
  if (typeof password !== 'string') return false;
  const [algorithm, nRaw, rRaw, pRaw, saltHex, hashHex, extra] = encodedHash.split('$');
  if (algorithm !== 'scrypt' || extra !== undefined || !/^(?:[1-9]\d*)$/.test(nRaw || '') ||
      !/^(?:[1-9]\d*)$/.test(rRaw || '') || !/^(?:[1-9]\d*)$/.test(pRaw || '') ||
      !/^[a-f\d]{32,64}$/i.test(saltHex || '') || !/^[a-f\d]{128}$/i.test(hashHex || '')) return false;
  const n = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (n < 2 ** 14 || n > 2 ** 18 || (n & (n - 1)) !== 0 || r > 16 || p > 4) return false;
  try {
    const expected = Buffer.from(hashHex, 'hex');
    const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length, {
      N: n, r, p, maxmem: 128 * 1024 * 1024,
    });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
};

const buildAuthOptions = (): AuthOptions => ({
  secret: readRuntimeSecret('AUTH_SECRET'),
  session: { strategy: 'jwt' as const, maxAge: 8 * 60 * 60 },
  // Configure one or more authentication providers
  providers: [
    CredentialsProvider({
      name: "Credentials",
      id: "credentials",

      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" }
      },

      async authorize(credentials, _req) {
        const ip = getRequestContext()?.clientIp ?? 'unknown';
        const key = rateLimitKey(ip);
        const t = throttle();
        const now = Date.now();

        const pending = t.pending.get(key) ?? 0;
        if (pending >= 1 || recentFailures(key, now).length >= MAX_FAILURES_PER_KEY) {
          const last = t.lastThrottleLog.get(key);
          if (last === undefined || now - last >= FAILURE_WINDOW_MS) {
            if (t.lastThrottleLog.size >= MAX_TRACKED_KEYS) {
              const oldest = t.lastThrottleLog.keys().next().value;
              if (oldest !== undefined) t.lastThrottleLog.delete(oldest);
            }
            t.lastThrottleLog.set(key, now);
            auditLog('login-throttled', { ip });
          }
          return null;
        }
        while (t.hashStarts.length && t.hashStarts[0] <= now - 60_000) t.hashStarts.shift();
        if (t.hashStarts.length >= MAX_HASH_STARTS_PER_MINUTE) {
          if (now - t.lastGlobalLog >= 60_000) {
            t.lastGlobalLog = now;
            auditLog('login-throttled', { ip, global: true });
          }
          return null;
        }
        t.hashStarts.push(now);

        let userName: string;
        let passwordHash: string;
        try {
          userName = readRuntimeSecret('USER_USERNAME');
          passwordHash = readRuntimeSecret('USER_PASSWORD_HASH');
        } catch {
          return null;
        }
        const submittedUser = typeof credentials?.username === 'string' ? credentials.username : '';
        t.pending.set(key, (t.pending.get(key) ?? 0) + 1);
        let passwordOk: boolean | null;
        try {
          passwordOk = await withHashSlot(() => verifyPassword(credentials?.password, passwordHash));
        } finally {
          const left = (t.pending.get(key) ?? 1) - 1;
          if (left > 0) t.pending.set(key, left); else t.pending.delete(key);
        }
        if (passwordOk === null) return null; // hash queue full: neither success nor a per-key failure
        const userOk = timingSafeEqual(sha256(submittedUser), sha256(userName));
        const { USER_FULL_NAME, USER_EMAIL } = process.env;
        if (!USER_FULL_NAME || !USER_EMAIL || !userOk || !passwordOk) {
          recordFailure(key, Date.now());
          auditLog('login', { ip, ok: false });
          return null;
        }
        t.failures.delete(key);
        auditLog('login', { ip, ok: true });
        const user: User = { id: "1", name: USER_FULL_NAME, email: USER_EMAIL, role: Role.admin };
        return user;
      }
    })
    // GithubProvider({
    //   clientId: process.env.GITHUB_ID,
    //   clientSecret: process.env.GITHUB_SECRET,
    // }),
    // ...add more providers here
  ],
  pages: { signIn: '/account/login', error: '/account/login' },
  callbacks: {
    async jwt({ token, user }: {token: JWT, user: User}) {
      /* Step 1: update the token based on the user object */
      if (user) {
        token.role = user.role;
      }
      return token;
    },

    session({ session, token }: {session: Session, token: JWT}) {
      /* Step 2: update the session.user based on the token object */
      if (token && session.user) {
        session.user.role = token.role;
      }
      return session;
    },
  },
});

let cachedAuthOptions: AuthOptions | null = null;

/** Built on first use so the secret is read at request time, never during `next build`. */
export const getAuthOptions = (): AuthOptions => (cachedAuthOptions ??= buildAuthOptions());

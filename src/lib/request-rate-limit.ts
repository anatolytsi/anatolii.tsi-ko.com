import type { IncomingMessage } from 'http';
import { getClientIp, rateLimitKey } from '@/lib/client-ip';
import { processState } from '@/lib/process-state';

const MAX_BUCKETS = 10_000;
const MAX_ACTIVE_RENDERS = 1;

type Bucket = { timestamps: number[]; windowMs: number };
const limiter = () => processState('rateLimiter', () => ({ buckets: new Map<string, Bucket>(), activeRenders: 0 }));

export const resetRateLimitsForTests = () => {
  const state = limiter();
  state.buckets.clear();
  state.activeRenders = 0;
};

/** Process-local concurrency guard for memory-intensive Chromium exports. */
export const acquireRenderSlot = (): (() => void) | null => {
  const state = limiter();
  if (state.activeRenders >= MAX_ACTIVE_RENDERS) return null;
  state.activeRenders += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    state.activeRenders -= 1;
  };
};

/** Process-local backstop; edge limits are still needed across workers and hosts. */
export const allowRequestWithinLimit = (
  req: Pick<IncomingMessage, 'socket' | 'headers'>,
  name: string,
  limit: number,
  windowMs: number,
): boolean => {
  const { buckets } = limiter();
  const now = Date.now();
  const key = `${name}:${rateLimitKey(getClientIp(req))}`;
  const timestamps = (buckets.get(key)?.timestamps || []).filter((t) => t > now - windowMs);
  if (timestamps.length >= limit) {
    buckets.set(key, { timestamps, windowMs });
    return false;
  }
  if (!buckets.has(key) && buckets.size >= MAX_BUCKETS) {
    for (const [bucketKey, bucket] of buckets) {
      if (!bucket.timestamps.some((t) => t > now - bucket.windowMs)) buckets.delete(bucketKey);
    }
    if (buckets.size >= MAX_BUCKETS) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
  }
  timestamps.push(now);
  buckets.set(key, { timestamps, windowMs });
  return true;
};

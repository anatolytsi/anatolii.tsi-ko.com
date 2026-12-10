import type { IncomingMessage } from 'http';
import { getClientIp, rateLimitKey } from '@/lib/client-ip';
import { processState } from '@/lib/process-state';

const MAX_BUCKETS = 10_000;

type Bucket = { timestamps: number[]; windowMs: number };
const limiter = () => processState('rateLimiter', () => ({ buckets: new Map<string, Bucket>() }));

export const resetRateLimitsForTests = () => {
  limiter().buckets.clear();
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

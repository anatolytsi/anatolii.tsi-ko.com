import type { NextApiRequest, NextApiResponse } from 'next';
import { createRoute } from '@/lib/api/route';
import { getDb } from '@/lib/mongodb';

const PING_TIMEOUT_MS = 2000;

/** Liveness + DB reachability for the container healthcheck. Reveals nothing beyond ok/not ok. */
const health = async (_req: NextApiRequest, res: NextApiResponse) => {
  res.setHeader('Cache-Control', 'no-store');
  let timer: NodeJS.Timeout | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('health ping timeout')), PING_TIMEOUT_MS);
    });
    await Promise.race([getDb().then((db) => db.command({ ping: 1 })), timeout]);
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(503).json({ ok: false });
  } finally {
    clearTimeout(timer);
  }
};

export default createRoute('health', { GET: health });

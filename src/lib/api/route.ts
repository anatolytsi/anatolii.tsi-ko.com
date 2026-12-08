import type { NextApiRequest, NextApiResponse } from 'next';

type Method = 'GET' | 'HEAD' | 'POST' | 'DELETE';
type Handler = (req: NextApiRequest, res: NextApiResponse) => Promise<unknown> | unknown;

const fail = (res: NextApiResponse) => {
  if (!res.headersSent) res.status(500).json({ error: 'Internal server error' });
};

export const createRoute = (name: string, handlers: Partial<Record<Method, Handler>>) =>
  async (req: NextApiRequest, res: NextApiResponse) => {
    const handler = handlers[req.method as Method];
    if (!handler) {
      res.setHeader('Allow', Object.keys(handlers).join(', '));
      return res.status(405).json({ error: 'Method not allowed' });
    }
    try {
      await handler(req, res);
    } catch (error) {
      console.error(`[api] ${name}`, error);
      return fail(res);
    }
    if (!res.writableEnded && !res.headersSent) {
      console.error(`[api] ${name} handler sent no response`);
      fail(res);
    }
  };

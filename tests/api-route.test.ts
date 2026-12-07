import { describe, expect, it, vi } from 'vitest';
import { createRoute } from '@/lib/api/route';

const makeRes = () => {
  const res: any = { headersSent: false, writableEnded: false, headers: {} as Record<string, string>, statusCode: 200, body: undefined };
  res.setHeader = (k: string, v: string) => { res.headers[k] = v; return res; };
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: unknown) => { res.body = b; res.headersSent = true; res.writableEnded = true; return res; };
  return res;
};

describe('createRoute', () => {
  it('answers 405 with Allow for unsupported methods', async () => {
    const res = makeRes();
    await createRoute('t', { GET: () => undefined, POST: () => undefined })({ method: 'PUT' } as any, res);
    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('GET, POST');
    expect(res.body).toEqual({ error: 'Method not allowed' });
  });

  it('returns 500 without leaking the error message', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = makeRes();
    await createRoute('t', { GET: () => { throw new Error('secret db host'); } })({ method: 'GET' } as any, res);
    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret');
    spy.mockRestore();
  });

  it('returns 500 when the handler sends nothing', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = makeRes();
    await createRoute('t', { GET: () => undefined })({ method: 'GET' } as any, res);
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Internal server error' });
    spy.mockRestore();
  });

  it('passes normal responses through', async () => {
    const res = makeRes();
    await createRoute('t', { GET: (_r, s) => s.status(200).json({ ok: true }) })({ method: 'GET' } as any, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

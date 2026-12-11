import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ isAdmin: vi.fn(), getDb: vi.fn(), insertOne: vi.fn() }));

vi.mock('@/lib/admin-auth', () => ({ isAdminRequest: h.isAdmin, hasTrustedOrigin: () => true }));
vi.mock('@/lib/request-rate-limit', () => ({ allowRequestWithinLimit: () => true }));
vi.mock('@/lib/audit-log', () => ({ auditLog: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ getDb: h.getDb }));

import cardRecord from '@/pages/api/home/homeCards/[id]';
import cards from '@/pages/api/home/homeCards/index';
import contentRecord from '@/pages/api/home/homeContent/[id]';
import content from '@/pages/api/home/homeContent/index';

const makeRes = () => {
  const res: any = { headersSent: false, writableEnded: false, statusCode: 200 };
  res.setHeader = () => res;
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = () => { res.headersSent = true; res.writableEnded = true; return res; };
  return res;
};
const makeReq = (method: string, body: unknown = {}) => ({
  method, body, query: { id: 'a'.repeat(24) }, headers: { 'content-type': 'application/json' },
  socket: { remoteAddress: '1.2.3.4' },
}) as any;

beforeEach(() => {
  vi.clearAllMocks();
  h.getDb.mockResolvedValue({ collection: () => ({
    findOne: async () => null, countDocuments: async () => 1, insertOne: h.insertOne,
  }) });
});

describe('home routes', () => {
  it.each([
    ['content list', content, 'GET'], ['content create', content, 'POST'],
    ['content read', contentRecord, 'GET'], ['content update', contentRecord, 'POST'], ['content delete', contentRecord, 'DELETE'],
    ['card list', cards, 'GET'], ['card create', cards, 'POST'],
    ['card read', cardRecord, 'GET'], ['card update', cardRecord, 'POST'], ['card delete', cardRecord, 'DELETE'],
  ])('%s refuses a non-admin before any DB call', async (_, route, method) => {
    h.isAdmin.mockResolvedValue(false);
    const res = makeRes();
    await route(makeReq(method), res);
    expect(res.statusCode).toBe(403);
    expect(h.getDb).not.toHaveBeenCalled();
  });

  it('allows one home content record only', async () => {
    h.isAdmin.mockResolvedValue(true);
    const res = makeRes();
    await content(makeReq('POST', { intro: 'Hi' }), res);
    expect(res.statusCode).toBe(409);
    expect(h.insertOne).not.toHaveBeenCalled();
  });
});

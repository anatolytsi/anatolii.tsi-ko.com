import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  isAdmin: vi.fn(),
  trusted: vi.fn(),
  getDb: vi.fn(),
  updateOne: vi.fn(),
  findOne: vi.fn(),
  deleteOne: vi.fn(),
}));

vi.mock('@/lib/admin-auth', () => ({ isAdminRequest: h.isAdmin, hasTrustedOrigin: h.trusted }));
vi.mock('@/lib/request-rate-limit', () => ({ allowRequestWithinLimit: () => true }));
vi.mock('@/lib/audit-log', () => ({ auditLog: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ getDb: h.getDb }));

import { crudCollectionRoute, crudRecordRoute } from '@/utils/resume/api-helper';
import { getContentGeneration } from '@/lib/content-version';
import { validateRecord } from '@/lib/record-validation';

const ID = 'a'.repeat(24);
const record = { title: 'English', order: 1, level: 'C1', isVisible: true };

const makeRes = () => {
  const res: any = { headersSent: false, writableEnded: false, statusCode: 200, body: undefined };
  res.setHeader = () => res;
  res.status = (c: number) => { res.statusCode = c; return res; };
  res.json = (b: unknown) => { res.body = b; res.headersSent = true; res.writableEnded = true; return res; };
  return res;
};
const makeReq = (over: Record<string, unknown> = {}) => ({
  method: 'POST', query: { id: ID }, headers: { 'content-type': 'application/json', origin: 'http://x' },
  body: record, socket: { remoteAddress: '1.2.3.4' }, ...over,
}) as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  h.isAdmin.mockResolvedValue(true);
  h.trusted.mockReturnValue(true);
  h.updateOne.mockResolvedValue({ matchedCount: 1 });
  h.findOne.mockResolvedValue({ _id: ID, ...record });
  h.deleteOne.mockResolvedValue({ deletedCount: 1 });
  h.getDb.mockResolvedValue({ collection: () => ({ updateOne: h.updateOne, findOne: h.findOne, deleteOne: h.deleteOne }) });
});

describe('crud routes', () => {
  it.each(['GET', 'POST', 'DELETE'])('rejects non-admin %s with 403 and no DB call', async (method) => {
    h.isAdmin.mockResolvedValue(false);
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq({ method }), res);
    expect(res.statusCode).toBe(403);
    expect(h.getDb).not.toHaveBeenCalled();
  });

  it('rejects non-admin collection GET with 403 and no DB call', async () => {
    h.isAdmin.mockResolvedValue(false);
    const res = makeRes();
    await crudCollectionRoute('languages')(makeReq({ method: 'GET', query: {} }), res);
    expect(res.statusCode).toBe(403);
    expect(h.getDb).not.toHaveBeenCalled();
  });

  it('rejects a wrong Origin on POST', async () => {
    h.trusted.mockReturnValue(false);
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq(), res);
    expect(res.statusCode).toBe(403);
    expect(h.getDb).not.toHaveBeenCalled();
  });

  it('rejects a non-JSON content type', async () => {
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq({ headers: { 'content-type': 'text/plain', origin: 'http://x' } }), res);
    expect(res.statusCode).toBe(403);
  });

  it('rejects an invalid body with 400', async () => {
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq({ body: { nope: 1 } }), res);
    expect(res.statusCode).toBe(400);
    expect(h.updateOne).not.toHaveBeenCalled();
  });

  it('updates with $set and bumps the content generation', async () => {
    const before = getContentGeneration();
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq(), res);
    expect(res.statusCode).toBe(200);
    expect(h.updateOne).toHaveBeenCalledTimes(1);
    expect(h.updateOne.mock.calls[0][1]).toEqual({ $set: validateRecord('languages', record) });
    expect(getContentGeneration()).toBeGreaterThan(before);
  });

  it('rejects DELETE with a bad id with 400', async () => {
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq({ method: 'DELETE', query: { id: 'bad' } }), res);
    expect(res.statusCode).toBe(400);
    expect(h.deleteOne).not.toHaveBeenCalled();
  });

  it('invalidates exports even when the re-read after an update fails', async () => {
    h.findOne.mockRejectedValue(new Error('re-read failed'));
    const before = getContentGeneration();
    const res = makeRes();
    await crudRecordRoute('languages')(makeReq(), res).catch(() => undefined);
    expect(h.updateOne).toHaveBeenCalledTimes(1);
    expect(getContentGeneration()).toBeGreaterThan(before);
  });
});

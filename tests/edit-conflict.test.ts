import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ getDb: vi.fn(), docs: new Map<string, Record<string, unknown>>() }));

vi.mock('@/lib/admin-auth', () => ({ isAdminRequest: async () => true, hasTrustedOrigin: () => true }));
vi.mock('@/lib/request-rate-limit', () => ({ allowRequestWithinLimit: () => true }));
vi.mock('@/lib/audit-log', () => ({ auditLog: vi.fn() }));
vi.mock('@/lib/mongodb', () => ({ getDb: h.getDb }));

import { diff, saveDraft, type Op, type Records, type Send } from '@/lib/admin/draft';
import { sanitizePersistedRecords } from '@/lib/record-validation';
import { crudCollectionRoute, crudRecordRoute } from '@/utils/resume/api-helper';

const ID = 'a'.repeat(24);
const REV = 'b'.repeat(24);
const OTHER = 'c'.repeat(24);
const language = { title: 'English', order: 1, level: 'C1', isVisible: true };

type Filter = { _id: unknown; _rev?: { $in: (string | null)[] } };
const matches = ({ _rev }: Filter, doc?: Record<string, unknown>) =>
  !!doc && (!_rev || _rev.$in.includes((doc._rev as string) ?? null));

beforeEach(() => {
  h.docs.clear();
  h.docs.set(ID, { ...language });
  h.getDb.mockResolvedValue({ collection: () => ({
    findOne: async ({ _id }: Filter) => h.docs.get(String(_id)) ?? null,
    updateOne: async (filter: Filter, { $set }: { $set: Record<string, unknown> }) => {
      const doc = h.docs.get(String(filter._id));
      if (!matches(filter, doc)) return { matchedCount: 0 };
      Object.assign(doc!, $set);
      return { matchedCount: 1 };
    },
    deleteOne: async (filter: Filter) => ({ deletedCount: matches(filter, h.docs.get(String(filter._id))) && h.docs.delete(String(filter._id)) ? 1 : 0 }),
    insertOne: async (doc: { _id: unknown }) => { h.docs.set(String(doc._id), { ...doc }); return { insertedId: doc._id }; },
    countDocuments: async () => h.docs.size,
  }) });
});

const post = async (body: unknown, id = ID) => {
  const res: any = { statusCode: 200, headersSent: false, writableEnded: false };
  res.setHeader = () => res;
  res.status = (code: number) => { res.statusCode = code; return res; };
  res.json = (data: unknown) => { res.body = data; res.headersSent = res.writableEnded = true; return res; };
  await crudRecordRoute('languages')({
    method: 'POST', query: { id }, headers: { 'content-type': 'application/json' }, body, socket: {},
  } as any, res);
  return res as { statusCode: number; body: any };
};

/** One tab's save against the route. `lose` drops the answer after the write. */
const sender = (lose = false): Send => async (op: Op, rev?: string) => {
  if (op.kind !== 'update') throw new Error('updates only');
  const res = await post({ ...op.body, _rev: rev, _base: op.base }, op.id);
  if (lose) return { ok: false, message: "the server didn't answer" };
  return res.statusCode < 300 ? { ok: true, record: res.body } : { ok: false, message: res.body.error };
};

const tab = (): Records => ({ languages: [{ _id: ID, ...language }] });
const edit = (records: Records, level: string): Records => ({ languages: [{ ...records.languages[0], level }] });

describe('two tabs editing one entry', () => {
  it('refuses the save of a tab that loaded before another save', async () => {
    const first = tab();
    const second = tab();
    expect((await saveDraft(first, edit(first, 'C2'), sender())).ok).toBe(true);
    const outcome = await saveDraft(second, edit(second, 'B1'), sender());
    expect(outcome).toMatchObject({ ok: false, message: expect.stringContaining('changed in another tab') });
    expect(h.docs.get(ID)!.level).toBe('C2');
    expect(outcome.draft.languages[0].level).toBe('B1');
  });

  it('lets the same tab save again, with the revision the server answered', async () => {
    const start = tab();
    const one = await saveDraft(start, edit(start, 'C2'), sender());
    const two = await saveDraft(one.saved, edit(one.draft, 'B2'), sender());
    expect(two.ok).toBe(true);
    expect(h.docs.get(ID)!.level).toBe('B2');
  });

  it('accepts its own write whose answer was lost, even after more typing', async () => {
    const start = tab();
    const lost = await saveDraft(start, edit(start, 'C2'), sender(true));
    const again = await saveDraft(lost.saved, edit(lost.draft, 'B2'), sender());
    expect(again.ok).toBe(true);
    expect(h.docs.get(ID)!.level).toBe('B2');
  });
});

describe('stale deletes, resent creates and refused saves', () => {
  const remove = async (base?: string) => {
    const res: any = { statusCode: 200, headersSent: false, writableEnded: false };
    res.setHeader = () => res;
    res.status = (code: number) => { res.statusCode = code; return res; };
    res.json = (data: unknown) => { res.body = data; res.headersSent = res.writableEnded = true; return res; };
    await crudRecordRoute('languages')({ method: 'DELETE', query: { id: ID, base }, headers: {}, socket: {} } as any, res);
    return res.statusCode as number;
  };

  it('does not delete what was edited since the tab loaded', async () => {
    h.docs.set(ID, { ...language, _rev: REV });
    expect(await remove('null')).toBe(409);
    expect(h.docs.has(ID)).toBe(true);
    expect(await remove(REV)).toBe(200);
  });

  const create = async (level: string) => {
    const res: any = { statusCode: 200, headersSent: false, writableEnded: false };
    res.setHeader = () => res;
    res.status = (code: number) => { res.statusCode = code; return res; };
    res.json = (data: unknown) => { res.body = data; res.headersSent = res.writableEnded = true; return res; };
    await crudCollectionRoute('languages')({
      method: 'POST', query: {}, headers: { 'content-type': 'application/json' }, body: { ...language, level, _id: OTHER }, socket: {},
    } as any, res);
    return res.statusCode as number;
  };

  it('takes a resent create until someone else has edited the record', async () => {
    expect(await create('C1')).toBe(201);
    expect(await create('C2')).toBe(201);
    await post({ ...language, level: 'A1', _base: [OTHER] }, OTHER);
    expect(await create('B1')).toBe(409);
    expect(h.docs.get(OTHER)!.level).toBe('A1');
  });

  it('keeps the loaded revision however often saving is refused or lost', async () => {
    for (const rejected of [true, false]) {
      let state = tab();
      const draft = edit(state, 'B1');
      for (let i = 0; i < 30; i++) {
        state = (await saveDraft(state, draft, async () => ({ ok: false, message: 'no', rejected }))).saved;
      }
      expect((await saveDraft(state, draft, sender())).ok).toBe(true);
      expect(state.languages[0]._tried?.length ?? 0).toBe(rejected ? 0 : 19);
      h.docs.set(ID, { ...language });
    }
  });
});

describe('POST with a revision', () => {
  it('answers 409 for a stale one, 404 for a deleted record, 400 for a malformed list', async () => {
    h.docs.set(ID, { ...language, _rev: REV });
    expect((await post({ ...language, _base: [OTHER] })).statusCode).toBe(409);
    expect((await post({ ...language, _base: [null] })).statusCode).toBe(409);
    expect((await post({ ...language, _base: [REV] }, 'd'.repeat(24))).statusCode).toBe(404);
    for (const _base of [REV, [{ $ne: null }], Array(21).fill(REV)]) {
      expect((await post({ ...language, _base })).statusCode).toBe(400);
    }
    expect(h.docs.get(ID)!._rev).toBe(REV);
  });

  it('stores a new revision even without one in the request', async () => {
    const res = await post(language);
    expect(res.statusCode).toBe(200);
    expect(res.body._rev).toMatch(/^[a-f\d]{24}$/);
    expect(h.docs.get(ID)!._rev).toBe(res.body._rev);
  });
});

describe('loaded records', () => {
  it('keep their revision, and it is not counted as an edit', () => {
    const [record] = sanitizePersistedRecords('languages', [{ _id: ID, _rev: REV, ...language }]);
    expect(record._rev).toBe(REV);
    const saved: Records = { languages: [record] };
    expect(diff(saved, { languages: [{ _id: ID, ...language }] })).toEqual([]);
  });
});

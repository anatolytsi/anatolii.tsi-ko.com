import { afterEach, describe, expect, it, vi } from 'vitest';

import { applySaved, countChanges, diff, isTemp, saveDraft, sameValue, sendOp, tempId, type Op, type Records } from '@/lib/admin/draft';

const saved: Records = {
  jobExperience: [{ _id: 'a', title: 'A', isVisible: true }, { _id: 'b', title: 'B', isVisible: true }],
  hobbies: [{ _id: 'h', title: 'Chess', order: 0, isVisible: true }],
};

describe('draft diff', () => {
  it('finds nothing for an unchanged draft, whatever the key order', () => {
    const draft: Records = { ...saved, jobExperience: [{ isVisible: true, title: 'A', _id: 'a' }, saved.jobExperience[1]] };
    expect(diff(saved, draft)).toEqual([]);
    expect(countChanges(saved, draft)).toBe(0);
  });

  it('orders creates and updates before deletes', () => {
    const id = tempId();
    const draft: Records = {
      jobExperience: [{ _id: 'b', title: 'B2', isVisible: true }, { _id: id, title: 'New', isVisible: true }],
      hobbies: saved.hobbies,
    };
    expect(diff(saved, draft).map((op) => op.kind)).toEqual(['create', 'update', 'delete']);
    // A new record carries the id it will be stored under (so a resent create cannot insert twice).
    expect(diff(saved, draft)[0]).toEqual({
      kind: 'create', collection: 'jobExperience', tempId: id, body: { title: 'New', isVisible: true, _id: id.slice(4) },
    });
    expect(id).toMatch(/^new:[a-f\d]{24}$/);
    expect(diff(saved, draft)[2]).toEqual({ kind: 'delete', collection: 'jobExperience', id: 'a', base: [null] });
  });

  it('compares nested values and ignores undefined keys', () => {
    expect(sameValue({ w: [{ name: 'x', link: 'y' }] }, { w: [{ link: 'y', name: 'x' }] })).toBe(true);
    expect(sameValue({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameValue({ w: [1, 2] }, { w: [2, 1] })).toBe(false);
  });

  it('marks draft-only ids', () => {
    expect(isTemp(tempId())).toBe(true);
    expect(isTemp('507f1f77bcf86cd799439011')).toBe(false);
  });
});

describe('saveDraft', () => {
  const ok = vi.fn(async (op: Op) => (op.kind === 'create' ? { ok: true as const, record: { _id: 'server-1' } } : { ok: true as const }));

  it('sends every change and renames a created record in both copies', async () => {
    const id = tempId();
    const draft: Records = { ...saved, jobExperience: [...saved.jobExperience, { _id: id, title: 'New', isVisible: true }] };
    const outcome = await saveDraft(saved, draft, ok);
    expect(outcome.ok).toBe(true);
    expect(outcome.draft.jobExperience.map((r) => r._id)).toEqual(['a', 'b', 'server-1']);
    expect(countChanges(outcome.saved, outcome.draft)).toBe(0);
  });

  it('stops at the first failure and keeps only what is left for the next Save', async () => {
    const draft: Records = {
      jobExperience: [{ _id: 'a', title: 'A2', isVisible: true }, { _id: 'b', title: 'B2', isVisible: true }],
      hobbies: [],
    };
    let calls = 0;
    const send = vi.fn(async () => (++calls === 2 ? { ok: false as const, message: 'HTTP 500' } : { ok: true as const }));
    const outcome = await saveDraft(saved, draft, send);
    expect(outcome).toMatchObject({ ok: false, message: 'HTTP 500', remaining: 2 });
    // a's update went through; b's update and the hobby delete are still to do.
    expect(diff(outcome.saved, outcome.draft).map((op) => `${op.kind}:${'id' in op ? op.id : ''}`)).toEqual(['update:b', 'delete:h']);
  });

  it('reports a write as attempted when its answer was lost, so Discard reloads', async () => {
    const draft: Records = { ...saved, hobbies: [] };
    const lost = vi.fn(async () => ({ ok: false as const, message: "the server didn't answer" }));
    const outcome = await saveDraft(saved, draft, lost);
    expect(outcome).toMatchObject({ ok: false, attempted: true });
    expect(outcome.saved).toBe(saved); // nothing recorded as landed: only `attempted` tells Discard to reload
  });

  it('reports no attempt when nothing was sent', async () => {
    const send = vi.fn(ok);
    const outcome = await saveDraft(saved, saved, send);
    expect(outcome).toMatchObject({ ok: true, attempted: false });
    expect(send).not.toHaveBeenCalled();
  });

  it('does not resend a create whose answer arrived', () => {
    const id = tempId();
    const op: Op = { kind: 'create', collection: 'hobbies', tempId: id, body: { title: 'Go', order: 1, isVisible: true } };
    const state = applySaved(saved, { ...saved, hobbies: [...saved.hobbies, { _id: id, ...op.body }] }, op, { _id: 'srv' });
    expect(diff(state.saved, state.draft)).toEqual([]);
  });
});

describe('sendOp', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stubFetch = (status: number, body: unknown) => {
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  };

  it('posts JSON to the record route and returns the stored record', async () => {
    const fetch = stubFetch(200, { _id: 'a', title: 'A' });
    const result = await sendOp({ kind: 'update', collection: 'jobExperience', id: 'a', body: { title: 'A' } });
    expect(result).toEqual({ ok: true, record: { _id: 'a', title: 'A' } });
    expect(fetch.mock.calls[0][0]).toBe('/api/resume/jobExperience/a');
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } });
  });

  it('sends portfolio write-ups to the portfolio API', async () => {
    const fetch = stubFetch(201, { _id: 'p' });
    await sendOp({ kind: 'create', collection: 'expPortfolios', tempId: 'new:1', body: {} });
    expect(fetch.mock.calls[0][0]).toBe('/api/portfolio/expPortfolios');
  });

  it('treats a delete of a record that is already gone as done', async () => {
    stubFetch(404, { error: 'Record not found' });
    expect(await sendOp({ kind: 'delete', collection: 'hobbies', id: 'h' })).toEqual({ ok: true });
  });

  it("passes on the API's error text, and says so when signed out", async () => {
    stubFetch(429, { error: 'Too many changes; try again later' });
    expect(await sendOp({ kind: 'update', collection: 'hobbies', id: 'h', body: {} })).toEqual({ ok: false, message: 'Too many changes; try again later', rejected: true });
    stubFetch(403, { error: 'Forbidden' });
    expect(await sendOp({ kind: 'update', collection: 'hobbies', id: 'h', body: {} }))
      .toEqual({ ok: false, rejected: true, message: 'you are signed out (sign in again in another tab, then retry)' });
  });

  it('reports a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    expect(await sendOp({ kind: 'delete', collection: 'hobbies', id: 'h' })).toEqual({ ok: false, message: "the server didn't answer" });
  });
});

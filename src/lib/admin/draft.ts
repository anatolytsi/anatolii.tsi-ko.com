/**
 * The admin editor's draft (reviews/v7/e4 mockup, "Admin editing"): edits change a client copy of the records only;
 * Save sends the difference to the existing record API, Discard drops it. Pure functions, so the diff and the save
 * order are tested without a browser.
 */

import { MAX_BASE, newRev } from '@/lib/revision';

/** `_rev`: the stored revision (src/lib/revision.ts). `_tried`: revisions sent by saves whose outcome is unknown. */
export type Rec = { _id?: string; _rev?: string; _tried?: string[] } & Record<string, unknown>;
/** Collection name → its records. Single-record collections (personalInfo, skills) hold one record. */
export type Records = Record<string, Rec[]>;

export type Op =
  | { kind: 'delete'; collection: string; id: string; base?: (string | null)[] }
  | { kind: 'update'; collection: string; id: string; body: Record<string, unknown>; base?: (string | null)[] }
  | { kind: 'create'; collection: string; tempId: string; body: Record<string, unknown> };

const TEMP_PREFIX = 'new:';

/**
 * An id for a record that exists only in the draft: `new:` + a random 24-hex id that the create sends as `_id`, so
 * the server stores the record under it and a create sent again (its answer was lost) does not insert twice.
 */
export const tempId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return TEMP_PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};
export const isTemp = (id: unknown) => typeof id === 'string' && id.startsWith(TEMP_PREFIX);

const body = (record: Rec): Record<string, unknown> => {
  const { _id, _rev, _tried, ...rest } = record;
  return rest;
};

/** Key-order-independent equality for plain JSON values (records come from JSON and from forms). */
export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    return a.length === other.length && a.every((value, i) => sameValue(value, other[i]));
  }
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length &&
    ka.every((k) => sameValue((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
};

/**
 * The writes that turn `saved` into `draft`: creates and updates first, deletes last, so a save that stops halfway
 * never has removed an entry while its replacement is still unsaved. The draft gains records only through `tempId`.
 */
/** The revisions a write may replace: the loaded one (always kept) and this tab's attempts of unknown outcome. */
const baseOf = (saved: Rec) => [saved._rev ?? null, ...(saved._tried ?? []).slice(1 - MAX_BASE)];

export const diff = (saved: Records, draft: Records): Op[] => {
  const deletes: Op[] = [];
  const updates: Op[] = [];
  const creates: Op[] = [];
  for (const collection of new Set([...Object.keys(saved), ...Object.keys(draft)])) {
    const before = new Map((saved[collection] ?? []).map((record) => [String(record._id), record]));
    const after = draft[collection] ?? [];
    const kept = new Set(after.map((record) => String(record._id)));
    for (const id of before.keys()) {
      if (!kept.has(id)) deletes.push({ kind: 'delete', collection, id, base: baseOf(before.get(id)!) });
    }
    for (const record of after) {
      const id = String(record._id);
      if (isTemp(id)) {
        creates.push({ kind: 'create', collection, tempId: id, body: { ...body(record), _id: id.slice(TEMP_PREFIX.length) } });
        continue;
      }
      const old = before.get(id);
      // The revision comes from the saved copy, which no form rewrites.
      if (old && !sameValue(body(old), body(record))) updates.push({ kind: 'update', collection, id, body: body(record), base: baseOf(old) });
    }
  }
  return [...creates, ...updates, ...deletes];
};

/** Records that differ between the copies: what the admin bar counts as "unsaved changes". */
export const countChanges = (saved: Records, draft: Records) => diff(saved, draft).length;

/** The saved copy after `op` succeeded; a create also renames the temp id in the draft. */
export const applySaved = (saved: Records, draft: Records, op: Op, stored?: Rec): { saved: Records; draft: Records } => {
  const list = (records: Records, collection: string) => records[collection] ?? [];
  if (op.kind === 'delete') {
    return { saved: { ...saved, [op.collection]: list(saved, op.collection).filter((r) => String(r._id) !== op.id) }, draft };
  }
  if (op.kind === 'update') {
    return {
      saved: { ...saved, [op.collection]: list(saved, op.collection).map((r) => String(r._id) === op.id ? { ...op.body, _id: op.id, _rev: stored?._rev } : r) },
      draft,
    };
  }
  const id = stored?._id ? String(stored._id) : String(op.body._id);
  return {
    saved: { ...saved, [op.collection]: [...list(saved, op.collection), { ...op.body, _id: id, _rev: stored?._rev }] },
    draft: { ...draft, [op.collection]: list(draft, op.collection).map((r) => r._id === op.tempId ? { ...r, _id: id } : r) },
  };
};

const AREAS: Record<string, string> = { expPortfolios: 'portfolio', homeContent: 'home', homeCards: 'home' };

/** Where each collection's records live in the API (src/pages/api/{resume,portfolio,home}/<collection>). */
export const apiPath = (collection: string) => `/api/${AREAS[collection] ?? 'resume'}/${collection}`;

/** `rejected`: the server refused the write, so it is certainly not stored. */
export type SendResult = { ok: true; record?: Rec } | { ok: false; message: string; rejected?: boolean };
export type Send = (op: Op, rev?: string) => Promise<SendResult>;

/** fetch-based sender: same-origin JSON, the API's own error text when it gives one. */
export const sendOp: Send = async (op, rev) => {
  let url = op.kind === 'create' ? apiPath(op.collection) : `${apiPath(op.collection)}/${encodeURIComponent(op.id)}`;
  if (op.kind === 'delete' && op.base) url += `?base=${op.base.map(String).join(',')}`;
  try {
    const response = await fetch(url, op.kind === 'delete'
      ? { method: 'DELETE', credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...op.body, _rev: rev, ...(op.kind === 'update' && { _base: op.base }) }) });
    const data = await response.json().catch(() => null);
    // Already gone (an earlier save deleted it but its answer was lost): the goal is reached.
    if (op.kind === 'delete' && response.status === 404) return { ok: true };
    if (!response.ok) {
      // The session expired (or the admin signed out in another tab): every route answers 403.
      if (response.status === 403) return { ok: false, rejected: true, message: 'you are signed out (sign in again in another tab, then retry)' };
      const text = data && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`;
      return { ok: false, message: text, rejected: response.status < 500 };
    }
    return { ok: true, record: data && typeof data === 'object' ? data : undefined };
  } catch {
    return { ok: false, message: "the server didn't answer" };
  }
};

export type SaveOutcome =
  | { ok: true; saved: Records; draft: Records; attempted: boolean }
  | { ok: false; saved: Records; draft: Records; message: string; remaining: number; attempted: boolean };

/**
 * Sends the writes one by one and stops at the first failure. The returned copies reflect every write that
 * succeeded, so Save again sends only what is left (no separate retry queue). `attempted` is true when any write was
 * sent, even one whose answer was lost: it may be live on the server, so Discard must reload instead of trusting
 * the local copy.
 */
export const saveDraft = async (saved: Records, draft: Records, send: Send = sendOp): Promise<SaveOutcome> => {
  const ops = diff(saved, draft);
  let state = { saved, draft };
  let attempted = false;
  for (let i = 0; i < ops.length; i++) {
    attempted = true;
    const op = ops[i];
    const rev = newRev();
    const result = await send(op, rev);
    if (!result.ok) {
      // The write may have landed (a lost answer): the next save must accept its revision as its own.
      if (op.kind === 'update' && !result.rejected) {
        state.saved = {
          ...state.saved,
          [op.collection]: state.saved[op.collection].map((r) =>
            String(r._id) === op.id ? { ...r, _tried: [...(r._tried ?? []), rev].slice(1 - MAX_BASE) } : r),
        };
      }
      return { ok: false, ...state, message: result.message, remaining: ops.length - i, attempted };
    }
    state = applySaved(state.saved, state.draft, op, result.record);
  }
  return { ok: true, ...state, attempted };
};

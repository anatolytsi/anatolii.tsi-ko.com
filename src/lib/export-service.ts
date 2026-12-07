import { processState } from '@/lib/process-state';
import { getContentGeneration, subscribeContentChanged } from '@/lib/content-version';
import { auditLog } from '@/lib/audit-log';

// `:owner` keys hold the admin's exports (public content plus private contact details); they are never served to others.
export type ExportKey =
  | 'resume:full' | 'resume:single' | 'resume:full:owner' | 'resume:single:owner'
  | 'portfolio:full' | 'preview:resume' | 'preview:portfolio';
type ExportValue = Buffer | string;

const TTL_MS = 60 * 60_000;
const SLOT_WAIT_MS = 20_000;

export class ExportBusyError extends Error {
  constructor() {
    super('Export renderer is busy');
    this.name = 'ExportBusyError';
  }
}

interface Waiter {
  grant: () => void;
}

const state = () => processState('exportService', () => ({
  cache: new Map<ExportKey, { value: ExportValue; generation: number; at: number }>(),
  inflight: new Map<string, Promise<ExportValue>>(),
  active: false,
  queue: [] as Waiter[],
  subscribed: false,
}));

const ensureSubscribed = () => {
  const s = state();
  if (s.subscribed) return;
  s.subscribed = true;
  subscribeContentChanged(() => state().cache.clear());
};

const fresh = (key: ExportKey) => {
  const entry = state().cache.get(key);
  if (entry && entry.generation === getContentGeneration() && Date.now() - entry.at < TTL_MS) return entry;
  return undefined;
};

export const isExportCached = (key: ExportKey): boolean => {
  ensureSubscribed();
  return !!fresh(key);
};

const acquireSlot = (): Promise<() => void> => {
  const s = state();
  const release = () => {
    const next = s.queue.shift();
    if (next) next.grant();
    else s.active = false;
  };
  if (!s.active) {
    s.active = true;
    return Promise.resolve(release);
  }
  return new Promise((resolve, reject) => {
    const waiter: Waiter = { grant: () => { clearTimeout(timer); resolve(release); } };
    const timer = setTimeout(() => {
      const idx = s.queue.indexOf(waiter);
      if (idx >= 0) s.queue.splice(idx, 1);
      reject(new ExportBusyError());
    }, SLOT_WAIT_MS);
    s.queue.push(waiter);
  });
};

export const getExport = async (key: ExportKey, render: () => Promise<ExportValue>): Promise<ExportValue> => {
  ensureSubscribed();
  const s = state();
  const hit = fresh(key);
  if (hit) return hit.value;

  const generation = getContentGeneration();
  const flightKey = `${key}@${generation}`;
  const existing = s.inflight.get(flightKey);
  if (existing) return existing;

  const run = (async () => {
    const release = await acquireSlot();
    const started = Date.now();
    let ok = false;
    try {
      const value = await render();
      ok = true;
      if (getContentGeneration() === generation) {
        s.cache.set(key, { value, generation, at: Date.now() });
      }
      return value;
    } finally {
      release();
      auditLog('export-render', { key, ms: Date.now() - started, ok });
    }
  })();
  s.inflight.set(flightKey, run);
  const cleanup = () => { if (s.inflight.get(flightKey) === run) s.inflight.delete(flightKey); };
  run.then(cleanup, cleanup);
  return run;
};

export const resetExportServiceForTests = (): void => {
  const s = state();
  s.cache.clear();
  s.inflight.clear();
  s.queue.length = 0;
  s.active = false;
};

import { processState } from '@/lib/process-state';
import { getContentGeneration, subscribeContentChanged } from '@/lib/content-version';
import { auditLog } from '@/lib/audit-log';

// `:owner` keys hold the admin's exports (public content plus private contact details); they are never served to others.
export type ExportKey =
  | 'resume:full' | 'resume:single' | 'resume:full:owner' | 'resume:single:owner'
  | 'portfolio:full';
type ExportValue = Buffer | string;

const TTL_MS = 60 * 60_000;
const SLOT_WAIT_MS = 20_000;
const WARM_DELAY_MS = 10_000;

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
  renderers: new Map<ExportKey, () => Promise<ExportValue>>(),
  warmTimer: undefined as ReturnType<typeof setTimeout> | undefined,
}));

const isPublicKey = (key: ExportKey) => !key.endsWith(':owner');

const ensureSubscribed = () => {
  const s = state();
  if (s.subscribed) return;
  s.subscribed = true;
  subscribeContentChanged(() => {
    state().cache.clear();
    scheduleWarm();
  });
};

/** One debounced warm-up after content changes: re-renders the remembered public exports, one at a time. */
const scheduleWarm = () => {
  const s = state();
  if (s.warmTimer) clearTimeout(s.warmTimer);
  s.warmTimer = setTimeout(() => {
    s.warmTimer = undefined;
    const jobs = [...s.renderers.entries()].filter(([key]) => isPublicKey(key));
    void (async () => {
      for (const [key, render] of jobs) {
        try { await getExport(key, render); } catch { /* logged by the render path */ }
      }
    })();
  }, WARM_DELAY_MS);
  s.warmTimer.unref?.();
};

/** An entry of the current content generation, possibly older than the TTL (then it is served stale and refreshed). */
const current = (key: ExportKey) => {
  const entry = state().cache.get(key);
  if (entry && entry.generation === getContentGeneration()) return entry;
  return undefined;
};

export const isExportCached = (key: ExportKey): boolean => {
  ensureSubscribed();
  return !!current(key);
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

const startRender = (key: ExportKey, render: () => Promise<ExportValue>): Promise<ExportValue> => {
  const s = state();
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

export const getExport = async (key: ExportKey, render: () => Promise<ExportValue>): Promise<ExportValue> => {
  ensureSubscribed();
  const s = state();
  if (isPublicKey(key)) s.renderers.set(key, render);
  const hit = current(key);
  if (hit) {
    if (Date.now() - hit.at >= TTL_MS) startRender(key, render).catch(() => {});
    return hit.value;
  }
  return startRender(key, render);
};

export const resetExportServiceForTests = (): void => {
  const s = state();
  s.cache.clear();
  s.inflight.clear();
  s.queue.length = 0;
  s.active = false;
  if (s.warmTimer) clearTimeout(s.warmTimer);
  s.warmTimer = undefined;
  s.renderers.clear();
};

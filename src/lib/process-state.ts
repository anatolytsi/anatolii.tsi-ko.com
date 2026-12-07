/**
 * Process-wide singleton state.
 *
 * Next.js bundles API routes and pages into separate webpack runtimes, so a plain module-level
 * variable exists once per runtime. State that must be shared across the whole Node process
 * (caches, counters, semaphores, rate-limit buckets) lives on globalThis under a registered symbol.
 */
export const processState = <T>(name: string, init: () => T): T => {
  const key = Symbol.for(`anatolii.${name}`);
  const store = globalThis as unknown as Record<symbol, T | undefined>;
  return (store[key] ??= init());
};

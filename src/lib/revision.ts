/**
 * Record revisions: every write stores a new random `_rev`, and an update names the revisions it was made from
 * (`_base`), so a tab that loaded the page before another save cannot overwrite it. Used by server and browser.
 */
const REV_RE = /^[a-f\d]{24}$/;

export const isRev = (value: unknown): value is string => typeof value === 'string' && REV_RE.test(value);

export const newRev = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** The most revisions one update may name: the loaded one and its own earlier attempts. */
export const MAX_BASE = 20;

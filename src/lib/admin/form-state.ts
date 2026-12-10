/**
 * Whether an open admin form holds typed text that a Cancel or a navigation would lose. Form state is plain data
 * (strings, booleans, numbers, arrays, objects), compared by value; a missing field equals an empty one.
 */
export function sameValues(a: unknown, b: unknown): boolean {
  if (Object.is(a ?? '', b ?? '')) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && a.length !== (b as unknown[]).length) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  return Object.keys({ ...left, ...right }).every((key) => sameValues(left[key], right[key]));
}

/** The question to ask before leaving the editor, or null when nothing would be lost. */
export function leavePrompt(changes: number, formDirty: boolean): string | null {
  if (changes) return `Leave without saving? ${changes} unsaved ${changes === 1 ? 'change' : 'changes'} will be lost.`;
  return formDirty ? 'Leave without saving? The text in the open form will be lost.' : null;
}

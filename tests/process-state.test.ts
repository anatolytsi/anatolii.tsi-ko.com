import { describe, expect, it } from 'vitest';
import { processState } from '@/lib/process-state';

describe('processState', () => {
  it('returns the same instance for the same name and initializes once', () => {
    let calls = 0;
    const a = processState('test.counter', () => { calls += 1; return { n: 0 }; });
    const b = processState('test.counter', () => { calls += 1; return { n: 1 }; });
    expect(a).toBe(b);
    expect(calls).toBe(1);
  });
});

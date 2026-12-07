import { describe, expect, it } from 'vitest';
import { validateRecord } from '@/lib/record-validation';

describe('validateRecord (smoke)', () => {
  it('rejects Mongo operator keys', () => {
    expect(validateRecord('hobbies', { title: 'x', order: 1, isVisible: true, $where: '1' })).toBeNull();
  });
  it('accepts a valid record', () => {
    expect(validateRecord('hobbies', { title: 'Chess', order: 1, isVisible: true })).toEqual({ title: 'Chess', order: 1, isVisible: true });
  });
});

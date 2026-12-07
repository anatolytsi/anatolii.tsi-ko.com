import { describe, expect, it } from 'vitest';
import { safeLink } from '@/components/common/SafeMarkdown';

describe('safeLink', () => {
  it.each(['/\\evil.com', '//evil.com', 'javascript:alert(1)', '/ok\npath'])('rejects %j', (value) => {
    expect(safeLink(value)).toBeNull();
  });
  it.each(['/resume', '#x', 'https://a.b', 'mailto:a@b.c'])('keeps %j', (value) => {
    expect(safeLink(value)).toBe(value);
  });
});

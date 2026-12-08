import { describe, expect, it } from 'vitest';
import { safeCallbackUrl } from '@/lib/safe-callback';

describe('safeCallbackUrl', () => {
  it('keeps same-site paths', () => {
    expect(safeCallbackUrl('/resume')).toBe('/resume');
    expect(safeCallbackUrl('/portfolio?x=1#a')).toBe('/portfolio?x=1#a');
    expect(safeCallbackUrl(['/resume', '/x'])).toBe('/resume');
  });

  it.each([
    undefined, '', 'resume', 'https://evil.example/', '//evil.example', '/\\evil.example', '/\tevil', '\\/evil',
    'javascript:alert(1)', `/${'a'.repeat(2048)}`, 42,
  ])('falls back to / for %j', (raw) => {
    expect(safeCallbackUrl(raw)).toBe('/');
  });
});

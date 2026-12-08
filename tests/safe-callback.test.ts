import { describe, expect, it } from 'vitest';
import { safeCallbackUrl } from '@/lib/safe-callback';

describe('safeCallbackUrl', () => {
  it('keeps same-site paths', () => {
    expect(safeCallbackUrl('/resume')).toBe('/resume');
    expect(safeCallbackUrl('/portfolio?x=1#a')).toBe('/portfolio?x=1#a');
    expect(safeCallbackUrl(['/resume', '/x'])).toBe('/resume');
  });

  it('keeps the path of an absolute URL on the same origin, as NextAuth sends it', () => {
    const origin = 'https://site.example';
    expect(safeCallbackUrl('https://site.example/portfolio?a=1#b', origin)).toBe('/portfolio?a=1#b');
    expect(safeCallbackUrl('https://site.example', origin)).toBe('/');
    expect(safeCallbackUrl('https://evil.example/resume', origin)).toBe('/');
    expect(safeCallbackUrl('http://site.example/resume', origin)).toBe('/');
    expect(safeCallbackUrl('https://site.example.evil.example/resume', origin)).toBe('/');
    expect(safeCallbackUrl('https://site.example\\@evil.example/', origin)).toBe('/');
    expect(safeCallbackUrl('https://site.example/resume')).toBe('/');   // no origin given: paths only
  });

  it.each([
    undefined, '', 'resume', 'https://evil.example/', '//evil.example', '/\\evil.example', '/\tevil', '\\/evil',
    'javascript:alert(1)', `/${'a'.repeat(2048)}`, 42,
  ])('falls back to / for %j', (raw) => {
    expect(safeCallbackUrl(raw)).toBe('/');
  });
});

import { createRequire } from 'node:module';
import * as sass from 'sass';
import { describe, expect, it } from 'vitest';

const nextConfig = createRequire(import.meta.url)('../next.config.js');

// Sass starts a stylesheet that has a non-ASCII character (an escape such as "\00a0" counts) with a BOM. Next
// concatenates the CSS modules of a page, so the BOM lands mid-file, joins the next selector, and that rule
// silently stops matching (it broke the whole CV sheet once).
describe('Sass options', () => {
  it('never emit a BOM', () => {
    const { css } = sass.compileString('.a { content: "\\00a0\\b7"; }', { ...nextConfig.sassOptions, style: 'compressed' });
    expect(css.charCodeAt(0)).not.toBe(0xfeff);
    expect(css).toContain(' ·');
  });
});

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SafeMarkdown } from '@/components/common/SafeMarkdown';

const render = (md: string) => renderToStaticMarkup(React.createElement(SafeMarkdown, null, md));

describe('SafeMarkdown rendering', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('gives sibling elements keys, so React logs no key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render('# T\n\n- a [x](https://a.b)\n- b <span>raw</span>\n\nOne **two** [three](javascript:x)\n\n![i](/api/resume/file/a.jpg)');
    expect(error.mock.calls.map((c) => String(c[0])).filter((m) => m.includes('key'))).toEqual([]);
  });

  it('keeps the start number of an ordered list', () => {
    expect(render('3. three\n4. four')).toContain('<ol start="3">');
  });

  it('still drops unsafe links and every other attribute', () => {
    const html = render('[x](javascript:void) [y](https://a.b "t")');
    expect(html).not.toContain('href="javascript');
    expect(html).toContain('<a href="https://a.b" rel="noopener noreferrer">y</a>');
  });
});

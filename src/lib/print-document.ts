import { readFileSync } from 'fs';
import path from 'path';

import { processState } from '@/lib/process-state';

/**
 * Self-contained HTML for the PDF renderer (reviews/ui-design.md §5-6): the page's markup plus the CSS the build made
 * for that page, with the fonts inlined as data: URLs. The renderer loads nothing else (puppeteerHelper allows data:
 * URLs only), so anything this document still points at would silently be missing from the PDF: it throws instead.
 */

/** The pages whose CSS a PDF uses: the CV (full), home (one page), the portfolio. */
export type PrintPage = '/resume' | '/' | '/portfolio';

const CSS_ENTRY = /^static\/css\/[\w-]+\.css$/;
const FONT_URL = /url\((['"]?)\/fonts\/carlito\/([\w-]+\.woff2)\1\)/g;

const nextDir = () => path.join(process.cwd(), '.next');

/** The CSS files of `_app` and the page, in the order the browser applies them, from Next's build manifest. */
export const pageCssFiles = (page: PrintPage, manifest: { pages: Record<string, string[]> }): string[] => {
  const files = [...(manifest.pages['/_app'] ?? []), ...(manifest.pages[page] ?? [])].filter((f) => f.endsWith('.css'));
  if (!files.length) throw new Error(`No built CSS for ${page}`);
  for (const file of files) if (!CSS_ENTRY.test(file)) throw new Error(`Unexpected CSS path in the build manifest: ${file}`);
  return [...new Set(files)];
};

/** Fonts become data: URLs (only the bundled Carlito files); any other url() left is an error. */
export const inlineFonts = (css: string, readFont: (name: string) => Buffer): string => {
  const out = css.replace(FONT_URL, (_m, _q, name: string) => `url(data:font/woff2;base64,${readFont(name).toString('base64')})`);
  const left = /url\((?!\s*['"]?data:)/i.exec(out);
  if (left) throw new Error(`The print CSS still loads a URL: ${out.slice(left.index, left.index + 80)}`);
  return out;
};

const readFont = (name: string) => readFileSync(path.join(process.cwd(), 'public', 'fonts', 'carlito', name));

/** The inlined CSS for a page, read once per build (the build id keys the cache). */
export const printCss = (page: PrintPage): string => {
  const dir = nextDir();
  const build = readFileSync(path.join(dir, 'BUILD_ID'), 'utf8').trim();
  const cache = processState('printCss', () => new Map<string, string>());
  const key = `${build}:${page}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const manifest = JSON.parse(readFileSync(path.join(dir, 'build-manifest.json'), 'utf8'));
  const css = pageCssFiles(page, manifest).map((file) => readFileSync(path.join(dir, file), 'utf8')).join('\n');
  const inlined = inlineFonts(css, readFont);
  cache.clear(); // one build at a time
  cache.set(key, inlined);
  return inlined;
};

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * A closed <details> makes Chromium on Linux (Alpine) print an extra, blank last page: the CV's "N courses" rows.
 * The print CSS hides the list inside, so they are printed open. Text is escaped in the markup: only real elements match.
 */
const openDetails = (markup: string): string => markup.replace(/<details(?![^>]*\sopen)(?=[\s>])/g, '<details open');

/** `markup`: React's static markup of the sheet. `css`: printCss(page). */
export const printDocument = ({ title, markup, css }: { title: string; markup: string; css: string }): string =>
  '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
  `<title>${escapeHtml(title)}</title><style>${css.replace(/<\/style/gi, '<\\/style')}</style></head>` +
  `<body class="pdf-export">${openDetails(markup)}</body></html>`;

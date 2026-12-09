import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * What the PDF checks need from a Chromium PDF. The catalog and font dictionaries are plain text in Chromium's
 * output (no object streams), so /Lang, the structure tree and the font names are read from the bytes; the text,
 * in reading order, comes from pdf.js.
 */
export const readPdf = async (bytes: Buffer) => {
  const raw = bytes.toString('latin1');
  const doc = await getDocument({ data: new Uint8Array(bytes), useSystemFonts: false }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i += 1) {
    const content = await (await doc.getPage(i)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str + (item.hasEOL ? '\n' : '') : '')).join(''));
  }
  await doc.cleanup();
  return {
    pages: pages.length,
    text: pages.join('\n'),
    lang: /\/Lang \(([^)]*)\)/.exec(raw)?.[1],
    tagged: /\/StructTreeRoot \d+ 0 R/.test(raw),
    fonts: [...new Set([...raw.matchAll(/\/BaseFont \/(?:[A-Z]{6}\+)?([\w-]+)/g)].map((m) => m[1]))].sort(),
  };
};

/** Asserts `needles` appear in this order in `text`; returns the positions for the message. */
export const order = (text: string, needles: string[]) => needles.map((n) => [n, text.indexOf(n)] as const);

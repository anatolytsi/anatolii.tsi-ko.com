import { expect, test } from './fixtures';
import { order, readPdf } from './pdf';

/** The public PDFs (reviews/ui-design.md §5-6): the v7 sheet printed, tagged, in English, with Carlito embedded. */

const get = async (request: import('@playwright/test').APIRequestContext, path: string) => {
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  return readPdf(await response.body());
};

const common = (pdf: Awaited<ReturnType<typeof readPdf>>) => {
  expect(pdf.lang).toBe('en');
  expect(pdf.tagged).toBe(true);
  expect(pdf.fonts).toEqual(['Carlito-Bold', 'Carlito-Regular']);
  expect(pdf.text).not.toContain('+00 000 0000'); // the phone: only in the owner's PDF
  expect(pdf.text).not.toMatch(/Edit|Hidden from visitors/); // no editor tools
};

test('the full CV: the CV page printed, header first, sections in order, no website reference', async ({ request }) => {
  const pdf = await get(request, '/resume.pdf');
  common(pdf);
  expect(pdf.pages).toBeLessThanOrEqual(2);
  const positions = order(pdf.text, ['Sample Person', 'Skills', 'Experience', 'Sample Engineer', 'Education', 'Certifications']);
  expect(positions.map(([, at]) => at).every((at, i, all) => at >= 0 && (i === 0 || at > all[i - 1]))).toBe(true);
  expect(pdf.text).toContain('Sample City');
  expect(pdf.text).not.toContain('Summary'); // the heading is hidden in print
  // Paper has nothing to click: the folded courses are written out.
  expect(pdf.text).toContain('4 Example School courses');
  for (const n of [1, 2, 3, 4]) expect(pdf.text).toContain(`Sample Course ${n}`);
});

test('the one-page CV fits one page, with the header band', async ({ request }) => {
  const pdf = await get(request, '/resume-single-page.pdf');
  common(pdf);
  expect(pdf.pages).toBe(1);
  expect(pdf.text.replace(/\s+/g, ' ')).toContain('4 Example School courses'); // the count only: no room for the list
  expect(pdf.text).not.toContain('Sample Course');
  const positions = order(pdf.text, ['Sample Person', 'Skills', 'Experience', 'Certifications']);
  expect(positions.map(([, at]) => at).every((at, i, all) => at >= 0 && (i === 0 || at > all[i - 1]))).toBe(true);
});

test('the portfolio PDF has the write-up', async ({ request }) => {
  const pdf = await get(request, '/portfolio.pdf');
  expect(pdf.lang).toBe('en');
  expect(pdf.tagged).toBe(true);
  expect(pdf.text).toContain('SAMPLE write-up of the sample project.');
  // Whose projects they are, above the title.
  expect(pdf.text).toMatch(/Anatolii Tsirkunenko[\s\S]*Selected project/);
});

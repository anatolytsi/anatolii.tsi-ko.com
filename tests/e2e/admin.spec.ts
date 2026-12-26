import AxeBuilder from '@axe-core/playwright';
import type { Browser, Page } from '@playwright/test';

import { blockAnalytics, expect, test } from './fixtures';
import { readPdf } from './pdf';

/** The admin editor end to end (signed in by login.setup.ts). Each test puts the data back as it found it. */

const visitorText = async (browser: Browser, path: string) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  await blockAnalytics(context);
  const page = await context.newPage();
  const response = await page.goto(path);
  expect(response?.status()).toBe(200); // an error sheet would make the "not.toContain" checks pass for nothing
  const text = await page.locator('main').innerText();
  await context.close();
  return text;
};

const bar = (page: Page) => page.locator('[class*="Admin_ed"]');
const saved = async (page: Page) => {
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Saved.' })).toBeVisible();
};

test('edit a job title, save with Ctrl+S, visitors see it, then put it back', async ({ page, browser }) => {
  await page.goto('/resume');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(bar(page)).toContainText('No changes yet');
  await page.getByRole('button', { name: 'Edit Sample Engineer', exact: true }).click();
  const title = page.getByRole('group', { name: 'Editing: Sample Engineer' }).getByLabel('Title', { exact: true });
  await expect(title).toBeFocused();
  await title.fill('Sample Engineer II');
  await title.press('Enter'); // Enter in a one-line field is Done
  await expect(bar(page)).toContainText('1 unsaved change');
  await page.keyboard.press('Control+s');
  await saved(page);
  expect(await visitorText(browser, '/resume')).toContain('Sample Engineer II');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Sample Engineer II' }).click();
  await page.getByRole('group', { name: 'Editing: Sample Engineer II' }).getByLabel('Title', { exact: true }).fill('Sample Engineer');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /Save/ }).click();
  await saved(page);
  const restored = await visitorText(browser, '/resume');
  expect(restored).toContain('Sample Engineer');
  expect(restored).not.toContain('Sample Engineer II');
});

test('a form refuses what the server would reject, and Discard drops the draft', async ({ page }) => {
  await page.goto('/resume');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Add experience' }).click();
  const form = page.getByRole('group', { name: 'New experience' });
  await form.getByLabel('Title', { exact: true }).fill('Draft only');
  await form.getByRole('textbox', { name: /^Start/ }).fill('someday');
  await form.getByRole('button', { name: 'Done' }).click();
  await expect(form.getByText('Enter a month, e.g. Mar 2020')).toBeVisible();
  await expect(form.getByRole('textbox', { name: /^Start/ })).toBeFocused();
  await form.getByRole('textbox', { name: /^Start/ }).fill('Jan 2024');
  await form.getByLabel('Present').check();
  await form.getByRole('button', { name: 'Done' }).click();
  await expect(bar(page)).toContainText('1 unsaved change');
  await page.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('group', { name: 'Discard changes' }).getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeFocused();
  await expect(page.locator('main')).not.toContainText('Draft only');
});

test('the editing state has no axe violations', async ({ page }) => {
  await page.goto('/resume');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Edit Sample Engineer', exact: true }).click();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Close' }).click();
});

test('leave an entry and a section out of the one-page PDF only, see it in the preview, then put them back', async ({ page, browser }) => {
  const onePage = async () => (await readPdf(await (await page.request.get('/resume-single-page.pdf')).body())).text;
  const preview = page.getByRole('region', { name: 'One-page PDF preview' });
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the scan would measure the sheet halfway through its fade-in
  await page.goto('/resume');
  await page.getByRole('button', { name: 'Preview one-page PDF' }).click();
  await expect(preview.getByRole('img')).toBeVisible();
  await expect(preview).toContainText('It fits on one page.');
  const before = await preview.getByRole('img').getAttribute('src');
  const scan = async () => (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations.map((v) => v.id);
  expect(await scan()).toEqual([]);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Leave Sample Course 2 out of the one-page PDF' }).click();
  await page.getByRole('button', { name: 'Leave Interests out of the one-page PDF' }).click();
  await expect(page.getByText('Not in the one-page PDF')).toHaveCount(2);
  // Out and back in is no change.
  await page.getByRole('button', { name: 'Leave Sample Course 3 out of the one-page PDF' }).click();
  await expect(bar(page)).toContainText('3 unsaved changes');
  await page.getByRole('button', { name: 'Put Sample Course 3 in the one-page PDF' }).click();
  await expect(bar(page)).toContainText('2 unsaved changes');
  await page.keyboard.press('Control+s');
  await saved(page);
  await expect(preview.getByRole('img')).toBeVisible(); // still open, and made again
  expect(await preview.getByRole('img').getAttribute('src')).not.toBe(before);
  const text = await onePage();
  expect(text).toContain('Sample Course 1');
  expect(text).not.toContain('Sample Course 2');
  expect(text).not.toContain('Sample hobby');
  const visitors = await visitorText(browser, '/resume');
  expect(visitors).toContain('Sample Course 2');
  expect(visitors).toContain('Sample hobby');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: 'Put Sample Course 2 in the one-page PDF' }).click();
  await page.getByRole('button', { name: 'Put Interests in the one-page PDF' }).click();
  await page.keyboard.press('Control+s');
  await saved(page);
  expect(await onePage()).toContain('Sample Course 2');
});

test('write up a portfolio entry, then remove the write-up', async ({ page, browser }) => {
  await page.goto('/portfolio');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: /^Write up Sample Engineer/ }).click();
  const text = page.getByRole('group', { name: 'Write-up: Sample Engineer' }).getByLabel('Write-up');
  await text.fill('E2E write-up for the sample job.');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.keyboard.press('Control+s');
  await saved(page);
  expect(await visitorText(browser, '/portfolio')).toContain('E2E write-up for the sample job.');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: /^Remove the write-up of Sample Engineer/ }).click();
  await page.getByRole('group', { name: /Remove the write-up/ }).getByRole('button', { name: 'Remove' }).click();
  await page.getByRole('button', { name: /Save/ }).click();
  await saved(page);
  const after = await visitorText(browser, '/portfolio');
  expect(after).toContain('SAMPLE write-up'); // the seeded project is still there
  expect(after).not.toContain('E2E write-up');
});

test("the admin's own CV PDFs add the phone, privately", async ({ page }) => {
  for (const path of ['/resume.pdf', '/resume-single-page.pdf']) {
    const response = await page.request.get(path); // the signed-in context's cookies
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toContain('no-store');
    const pdf = await readPdf(await response.body());
    expect(pdf.text).toContain('+00 000 0000');
    expect(pdf.text).toContain('Sample City');
  }
});

test('edit the home intro and add a card, visitors see both, then put it back', async ({ page, browser }) => {
  const intro = () => page.getByRole('group', { name: 'Editing: intro' }).getByLabel('Intro', { exact: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // Nothing is stored yet: the defaults are the first draft (the texts and six entries).
  await expect(bar(page)).toContainText('7 unsaved changes');
  await page.getByRole('button', { name: 'Edit intro' }).click();
  const original = await intro().inputValue();
  await intro().fill('E2E home intro.');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Add entry' }).click();
  const form = page.getByRole('group', { name: 'New entry' });
  await form.getByLabel('Title', { exact: true }).fill('E2E card');
  await form.getByRole('button', { name: 'Done' }).click();
  await expect(bar(page)).toContainText('8 unsaved changes');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press('Control+s');
  await saved(page);
  const text = await visitorText(browser, '/');
  expect(text).toContain('E2E home intro.');
  expect(text).toContain('E2E card');

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(bar(page)).toContainText('No changes yet');
  await page.getByRole('button', { name: 'Edit intro' }).click();
  await intro().fill(original);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Delete E2E card' }).click();
  await page.getByRole('group', { name: 'Delete E2E card?' }).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: /^Save/ }).click();
  await saved(page);
  const restored = await visitorText(browser, '/');
  expect(restored).toContain(original);
  expect(restored).not.toContain('E2E card');
  expect(restored).toContain('A hyperloop pod');
});

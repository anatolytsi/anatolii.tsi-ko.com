import { expect, test } from './fixtures';

/** The phone layout (393 CSS px, like an iPhone 17 Pro): the header, the download buttons, no sideways scroll. */
test.use({ viewport: { width: 393, height: 852 } });

const box = async (locator: import('@playwright/test').Locator) => {
  const b = await locator.boundingBox();
  if (!b) throw new Error('not visible');
  return b;
};

for (const path of ['/', '/resume']) {
  test(`${path}: the name and role sit centred beside the round photo`, async ({ page }) => {
    await page.goto(path);
    const photo = page.getByRole('img', { name: /^Portrait of / });
    await expect(photo).toBeVisible();
    const p = await box(photo);
    const name = await box(page.locator('h1').first());
    const title = await box(page.locator('main#main').getByText('Software Engineer').first());
    // The name and the role block lies (within font-metric rounding) inside the photo's height, and its centre is
    // the photo's centre.
    expect(name.y).toBeGreaterThanOrEqual(p.y - 6);
    expect(title.y + title.height).toBeLessThanOrEqual(p.y + p.height + 6);
    const centre = (name.y + title.y + title.height) / 2;
    expect(Math.abs(centre - (p.y + p.height / 2))).toBeLessThan(6);
    expect(await photo.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('50%');
    // No title line (the real data has none) on /resume: the name alone is centred on the photo, no empty row under it.
    if (path === '/resume') {
      await page.locator('main#main').getByText('Software Engineer').first().evaluate((el) => { el.style.display = 'none'; });
      const alone = await box(page.locator('h1').first());
      expect(Math.abs(alone.y + alone.height / 2 - (p.y + p.height / 2))).toBeLessThan(6);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
  });
}

test('the download buttons are real buttons: 44px tall and named PDF', async ({ page }) => {
  await page.goto('/resume');
  for (const name of ['Full CV (PDF)', 'One-page CV (PDF)']) {
    const link = page.getByRole('link', { name });
    await expect(link).toBeVisible();
    expect((await box(link)).height).toBeGreaterThanOrEqual(44);
  }
  await page.goto('/');
  const main = page.getByRole('link', { name: 'Download CV (PDF)' });
  expect((await box(main)).height).toBeGreaterThanOrEqual(44);
  expect(await main.getAttribute('href')).toBe('/resume.pdf');
  expect(await main.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('none');
});

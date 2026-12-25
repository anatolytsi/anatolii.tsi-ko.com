import { expect, test } from './fixtures';

/** The phone layout (393 CSS px, like an iPhone 17 Pro): the header, the download buttons, no sideways scroll. */
test.use({ viewport: { width: 393, height: 852 } });

const box = async (locator: import('@playwright/test').Locator) => {
  const b = await locator.boundingBox();
  if (!b) throw new Error('not visible');
  return b;
};

test('/: the framed photo and the name side by side, then the headline and the download', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const photo = page.getByRole('img', { name: /^Portrait of / });
  const p = await box(photo);
  const name = await box(page.getByRole('heading', { level: 1 }));
  const download = await box(page.getByRole('link', { name: 'Download CV (PDF)' }));
  expect(name.x).toBeGreaterThan(p.x + p.width);
  expect(name.y).toBeGreaterThan(p.y);
  expect(name.y + name.height).toBeLessThan(p.y + p.height);
  expect(download.y).toBeGreaterThan(p.y + p.height);
  // The owner's photo is shown as it is: no filter and no blending, also in the dark.
  expect(await photo.evaluate((el) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (c.opacity !== '1' || c.filter !== 'none' || c.mixBlendMode !== 'normal') return e.className;
    }
    return 'as it is';
  })).toBe('as it is');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
});

test('/resume: a centred profile header, the name right under the photo, no empty side column', async ({ page }) => {
  await page.goto('/resume');
  const photo = page.getByRole('img', { name: /^Portrait of / });
  const p = await box(photo);
  const name = await box(page.locator('h1').first());
  expect(await photo.evaluate((el) => getComputedStyle(el).borderRadius)).toBe('50%');
  expect(Math.abs(p.x + p.width / 2 - (name.x + name.width / 2))).toBeLessThan(4);
  expect(name.y).toBeGreaterThan(p.y + p.height - 1);
  expect(name.y - (p.y + p.height)).toBeLessThan(24);
  // Both downloads on one row, right under the nav.
  const full = await box(page.getByRole('link', { name: 'Download CV (PDF)' }));
  const one = await box(page.getByRole('link', { name: 'One page (PDF)' }));
  expect(Math.abs(full.y - one.y)).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
});

test('the downloads are full-size targets: 44px tall and named PDF', async ({ page }) => {
  await page.goto('/resume');
  for (const name of ['Download CV (PDF)', 'One page (PDF)']) {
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

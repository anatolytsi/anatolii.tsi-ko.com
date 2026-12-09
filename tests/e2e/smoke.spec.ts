import { expect, test } from './fixtures';

/** Visitors' pages: they load, say what they are, and show no errors (console, page, same-origin requests). */
const pages = [
  { path: '/', h1: /Sample Person|Hi, I'm/ },
  { path: '/resume', h1: 'Sample Person' },
  { path: '/portfolio', h1: /Selected project/ },
  { path: '/account/login', h1: 'Sign in' },
];

for (const { path, h1 } of pages) {
  test(`${path} renders for visitors`, async ({ page, problems }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1').first()).toHaveText(h1);
    await expect(page.locator('main#main')).toHaveCount(1);
    await page.waitForLoadState('networkidle');
    expect(problems).toEqual([]);
  });
}

test('security headers and no inline scripts', async ({ page }) => {
  const response = await page.goto('/resume');
  const csp = response!.headers()['content-security-policy'] ?? '';
  expect(csp).toContain('script-src');
  const scriptSrc = /script-src([^;]*)/.exec(csp)?.[1] ?? '';
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc).not.toContain("'unsafe-eval'");
  // Next's page data is JSON, not a script; anything else inline would be blocked by the CSP.
  const inline = await page.locator('script:not([src]):not([type="application/json"])').count();
  expect(inline).toBe(0);
});

test('the public CV hides the phone number and the admin bar', async ({ page }) => {
  await page.goto('/resume');
  await expect(page.locator('body')).not.toContainText('+00 000 0000');
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
});

test('unknown pages answer 404 with a status sheet', async ({ page, problems }) => {
  const response = await page.goto('/does-not-exist');
  expect(response?.status()).toBe(404);
  await expect(page.locator('h1')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});

test('the CV PDF downloads', async ({ request }) => {
  const response = await request.get('/resume.pdf');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('health is ok', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
});

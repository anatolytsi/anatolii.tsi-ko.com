import { expect, test } from './fixtures';

/** Visitors' pages: they load, say what they are, and show no errors (console, page, same-origin requests). */
const pages = [
  { path: '/', h1: 'Sample Person' },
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
  const inline = await page.locator('script:not([src]):not([type="application/json"]):not([type="application/ld+json"])').count();
  expect(inline).toBe(0);
});

test('the home page is short and does not repeat the CV', async ({ page }) => {
  await page.goto('/');
  for (const heading of ['Where my software runs', 'Away from work', 'Contact']) {
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  }
  for (const heading of ['Experience', 'Education', 'Skills']) {
    await expect(page.getByRole('heading', { name: heading, exact: true })).toHaveCount(0);
  }
  await expect(page.getByRole('main').getByRole('link', { name: 'Read it here' })).toHaveAttribute('href', '/resume');
});

test('pages carry link-preview tags with absolute URLs', async ({ page, baseURL }) => {
  for (const [path, title] of [['/', /Sample Person/], ['/resume', /^CV · Sample Person$/]] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    expect(await page.locator('meta[property="og:title"]').getAttribute('content')).toMatch(title);
    expect(await page.locator('meta[property="og:url"]').getAttribute('content')).toBe(`${baseURL}${path === '/' ? '/' : path}`);
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toMatch(new RegExp(`^${baseURL}/api/resume/og/media-`));
    expect(await page.locator('meta[name="description"]').getAttribute('content')).not.toBe('');
  }
});

test('the sitemap lists the public pages', async ({ request, baseURL }) => {
  const xml = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/', '/resume', '/resume.pdf', '/portfolio']) expect(xml).toContain(`${baseURL}${path}</loc>`);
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
  // Inline, so a phone's viewer (and in-app browsers) can open it instead of stalling on a forced download.
  expect(response.headers()['content-disposition']).toMatch(/^inline; filename=/);
  expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test('health is ok', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
});

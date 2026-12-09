import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';

/** Google Analytics never loads in tests: no hits on the real property, no dependence on the internet. */
const ANALYTICS = /googletagmanager\.com|google-analytics\.com/;
export const blockAnalytics = (context: BrowserContext) => context.route(ANALYTICS, (route) => route.abort());

/**
 * Every page: Google Analytics is blocked (via `context`); console errors, page errors and failed or erroring
 * same-origin requests are collected in `problems`, so a spec can assert there were none.
 */
export const test = base.extend<{ problems: string[] }>({
  context: async ({ context }, provide) => {
    await blockAnalytics(context);
    await provide(context);
  },
  problems: [async ({ page, baseURL }, provide) => {
    const problems: string[] = [];
    const sameOrigin = (url: string) => url.startsWith(`${baseURL}/`);
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      // The aborted analytics requests (Chromium names the host in the text, WebKit in the location).
      if (ANALYTICS.test(text) || ANALYTICS.test(message.location().url)) return;
      if (expected(message.location().url)) return; // the browser's own line for an expected 404
      problems.push(`console: ${text}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    page.on('requestfailed', (request) => {
      if (sameOrigin(request.url())) problems.push(`failed: ${request.url()} ${request.failure()?.errorText}`);
    });
    page.on('response', (response) => {
      const url = response.url();
      if (sameOrigin(url) && response.status() >= 400 && !expected(url)) {
        problems.push(`${response.status()} ${url}`);
      }
    });
    await provide(problems);
  }, { auto: true }],
});

/**
 * Requests that answer an error status on purpose: the unknown page the 404 specs open, and the data request Next's
 * client router makes for it (`/_next/data/<build>/does-not-exist.json`).
 */
const expected = (url: string) => /\/does-not-exist(\.json)?$/.test(url.split(/[?#]/)[0]);

export { expect };

export const signIn = async (page: Page, username: string, password: string) => {
  await page.goto('/account/login');
  await page.locator('#login-user').fill(username);
  await page.locator('#login-pass').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/account/login'));
};

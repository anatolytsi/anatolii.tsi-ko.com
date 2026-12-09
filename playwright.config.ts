import { defineConfig, devices } from '@playwright/test';

import { E2E } from './tests/e2e/env.mjs';

/**
 * End-to-end gates (Phase F): smoke and accessibility on Chromium and on WebKit with an iPhone profile, then the
 * admin round trip on Chromium. Server: tests/e2e/serve.mjs (sample data, throw-away secrets) on the standalone
 * build. Local: `npm run build && npm run e2e` with MongoDB on E2E_MONGO_URI.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /.*\.spec\.ts$/,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: E2E.baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'login', testMatch: /login\.setup\.ts$/, use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium', testIgnore: /admin\.spec\.ts$/, use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit-iphone', testMatch: /(smoke|a11y|layout)\.spec\.ts$/, use: { ...devices['iPhone 13'] } },
    // Writes data the read-only specs look at: runs after them, one test at a time. No retries: a failed attempt
    // may leave its edit saved, and a retry would start from that state.
    {
      name: 'admin',
      retries: 0,
      testMatch: /admin\.spec\.ts$/,
      dependencies: ['login', 'chromium', 'webkit-iphone'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], storageState: 'tests/e2e/.auth/admin.json' },
    },
  ],
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: `${E2E.baseURL}/api/health`,
    timeout: 60_000,
    reuseExistingServer: false,
    stdout: 'pipe',
  },
});

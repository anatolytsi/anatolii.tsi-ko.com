import { E2E } from './env.mjs';
import { signIn, test as setup } from './fixtures';

// One sign-in for the whole run: the login throttle allows one pending attempt per client (src/lib/auth-options.ts).
setup('sign in as the admin', async ({ page }) => {
  await signIn(page, E2E.username, E2E.password);
  await page.context().storageState({ path: 'tests/e2e/.auth/admin.json' });
});

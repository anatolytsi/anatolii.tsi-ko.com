import AxeBuilder from '@axe-core/playwright';

import { expect, test } from './fixtures';

/** axe (WCAG 2.x A and AA) on every public page, light and dark. Any violation fails. */
const paths = ['/', '/resume', '/portfolio', '/account/login', '/does-not-exist'];

for (const scheme of ['light', 'dark'] as const) {
  for (const path of paths) {
    test(`${path} has no axe violations (${scheme})`, async ({ page, problems }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const summary = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
      expect(summary).toEqual([]);
      expect(problems).toEqual([]);
    });
  }
}

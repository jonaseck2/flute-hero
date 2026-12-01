import { test as base, expect } from '@playwright/test';

/**
 * Every spec imports `test` from here. The app shows its welcome on a fresh store, so each page gets
 * `progression.welcomed = true` merged into `flute-hero.v1` after the spec's own seed (the seed is added at the first
 * `goto`, so it runs after any `addInitScript` the spec made). A spec that tests the welcome sets `test.use({ welcome: true })`.
 */
export const test = base.extend<{ welcome: boolean }>({
  welcome: [false, { option: true }],
  page: async ({ page, welcome }, use) => {
    if (!welcome) {
      const goto = page.goto.bind(page);
      let seeded = false;
      page.goto = async (...args: Parameters<typeof goto>) => {
        if (!seeded) {
          seeded = true;
          await page.addInitScript(() => {
            const k = 'flute-hero.v1';
            let v: Record<string, unknown> = {};
            try {
              v = JSON.parse(localStorage.getItem(k) ?? '{}');
            } catch {
              // an unreadable store is replaced
            }
            const prog = (v.progression ?? {}) as Record<string, unknown>;
            if (prog.welcomed === undefined) localStorage.setItem(k, JSON.stringify({ ...v, progression: { ...prog, welcomed: true } }));
          });
        }
        return goto(...args);
      };
    }
    await use(page);
  },
});
export { expect };

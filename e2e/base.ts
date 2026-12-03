import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every spec imports `test` from here. The app shows its welcome on a fresh store, so each page gets
 * `progression.welcomed = true` merged into `flute-hero.v1` after the spec's own seed (the seed is added at the first
 * `goto`, so it runs after any `addInitScript` the spec made). A spec that tests the welcome sets `test.use({ welcome: true })`.
 */
export const test = base.extend<{ welcome: boolean }>({
  welcome: [false, { option: true }],
  page: async ({ page, welcome }, use) => {
    // index.html links a Google Fonts stylesheet, and `page.goto` waits for the load event, so one stalled request to
    // fonts.googleapis.com holds the first navigation of a run until the 120 s test timeout (measured 2026-12-01:
    // a held request gave a 15 s goto timeout, an answered or empty one 17-290 ms, 36 busy loops on 12 cores 290 ms).
    // The app falls back to its system font, so the tests never need the network.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' }));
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

/** Opens the song screen's options sheet (the ⋯ button) unless it is open already, and waits for it. */
export async function openSongOptions(page: Page): Promise<void> {
  const sheet = page.getByTestId('song-options-sheet');
  if (!(await sheet.isVisible())) await page.getByTestId('song-options').click();
  await expect(sheet).toBeVisible();
}

/** Expands the options sheet's collapsed Key row so the key buttons can be used. */
export async function expandKeys(page: Page): Promise<void> {
  const d = page.getByTestId('key-details');
  if ((await d.getAttribute('open')) === null) await d.locator('summary').click();
}

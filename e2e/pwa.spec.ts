import { test, expect } from './base';

// The first visit installs the worker, which claims the page (controllerchange). Before 2026-12-02
// that reloaded the page and emptied a half-typed song (found as a goals.spec failure).
test('first install does not reload the page under the player', async ({ page }) => {
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.goto('/#/entry');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  await page.waitForTimeout(1000);
  expect(loads).toBe(1);
  await page.getByTestId('entry-title').fill('Half typed');
  await expect(page.getByTestId('entry-title')).toHaveValue('Half typed');
});

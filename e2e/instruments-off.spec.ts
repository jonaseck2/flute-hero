import { test, expect } from './base';
import { fixture } from './fixture';

test('feature off: no instrument pickers, soprano completes Practice', async ({ page }) => {
  // Seeded before the app loads, so the app's own first write cannot overwrite it.
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, JSON.stringify({ settings: { instrument: 'tenor', features: { instruments: false } } }));
  });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('start')).toBeVisible();
  await expect(page.locator('[data-testid^="song-instrument-"]')).toHaveCount(0);
  await expect(page.getByTestId('recorder-chip')).toHaveCount(0);
  await expect(page.getByTestId('transposed')).toHaveCount(0);
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('stars')).toHaveText('3');
});

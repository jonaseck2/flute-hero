import { test, expect } from './base';
import { fixture } from './fixture';

test('tenor completes Practice with 3 stars', async ({ page }) => {
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await page.getByTestId('instrument-tenor').click();
  await page.getByTestId('settings-close').click();
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('recorder-chip')).toHaveText('Tenor');
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('stars')).toHaveText('3');
});

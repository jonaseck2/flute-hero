import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('alto shows the transposed chip, the legend, and completes Practice', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('song-instrument-alto').click();
  await expect(page.getByTestId('transposed')).toBeVisible();
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('fingering')).toBeVisible();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('stars')).toHaveText('3');
});

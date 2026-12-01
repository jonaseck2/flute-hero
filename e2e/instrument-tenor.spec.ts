import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('tenor completes Practice with 3 stars', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('song-instrument-tenor').click();
  await expect(page.getByTestId('song-instrument-tenor')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('stars')).toHaveText('3');
});

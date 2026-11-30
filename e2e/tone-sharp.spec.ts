import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

// Runs in the 'sharp' Playwright project: the fake microphone plays the song 40 cents sharp.
test('a run 40 cents sharp gets the "less air" tip', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('tone-tip')).toContainText('less air');
});

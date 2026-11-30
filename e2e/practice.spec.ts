import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('practice: the fake recorder earns 3 stars', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('stars')).toHaveText('3');
});

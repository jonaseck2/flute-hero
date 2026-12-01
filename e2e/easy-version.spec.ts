import { test, expect } from './base';

// Easy version is parked (2026-12-01): folding dropped main notes of The British Grenadiers.
test('Easy plays every note of The British Grenadiers: no "Easy version" chip, no settings row', async ({ page }) => {
  await page.goto('/#/play/british-grenadiers?mode=practice');
  await page.getByTestId('level-easy').click();
  await expect(page.getByTestId('easy-version')).toHaveCount(0);
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('settings-sheet')).toBeVisible();
  await expect(page.getByTestId('feature-easyVersion')).toHaveCount(0);
});

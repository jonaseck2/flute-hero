import { test, expect } from './base';

test('Easy leaves out ornament notes of The British Grenadiers and says so; Medium keeps every note', async ({ page }) => {
  await page.goto('/#/play/british-grenadiers?mode=practice');
  await page.getByTestId('level-easy').click();
  await expect(page.getByTestId('easy-version')).toBeVisible();
  await expect(page.getByTestId('easy-version')).toHaveAttribute('title', /quick ornament notes are left out/);
  await page.getByTestId('level-medium').click();
  await expect(page.getByTestId('easy-version')).toHaveCount(0);
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('settings-sheet')).toBeVisible();
  await expect(page.getByTestId('feature-easyVersion')).toBeVisible();
});

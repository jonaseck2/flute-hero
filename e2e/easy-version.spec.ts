import { test, expect } from '@playwright/test';

// Library songs open straight from the address. British Grenadiers has sixteenths that fold at Easy tempo.
const url = '/#/play/british-grenadiers?mode=practice';

test('Easy shows the "Easy version" chip for The British Grenadiers, Medium does not', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(url);
  await page.getByTestId('level-easy').click();
  await expect(page.getByTestId('easy-version')).toBeVisible();
  await expect(page.getByTestId('easy-version')).toHaveText('Easy version');
  const box = await page.getByTestId('easy-version').boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
  await page.getByTestId('level-medium').click();
  await expect(page.getByTestId('easy-version')).toHaveCount(0);
  await page.getByTestId('level-hard').click();
  await expect(page.getByTestId('easy-version')).toHaveCount(0);
  await page.getByTestId('level-easy').click();
  await expect(page.getByTestId('easy-version')).toBeVisible();
});

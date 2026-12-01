import { test, expect } from './base';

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

test('Listen at Medium still counts after the switch to Easy rebuilds the screen', async ({ page }) => {
  await page.goto('/#/play/british-grenadiers?mode=playalong');
  await page.getByTestId('level-medium').click();
  await expect(page.getByTestId('listen')).toHaveAttribute('data-listened', 'false');
  await page.getByTestId('listen').click();
  await page.getByTestId('listen').click(); // stop
  await expect(page.getByTestId('listen')).toHaveAttribute('data-listened', 'true');
  await page.getByTestId('level-easy').click();
  await expect(page.getByTestId('easy-version')).toBeVisible(); // the screen was rebuilt
  await expect(page.getByTestId('listen')).toHaveAttribute('data-listened', 'true');
});

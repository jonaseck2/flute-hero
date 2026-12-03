import { test, expect, openSongOptions } from './base';

test.use({ viewport: { width: 360, height: 740 } });

test('march click toggle: only on a march in Play along, 44 px, remembered', async ({ page }) => {
  await page.goto('/#/play/york-fusiliers');
  const toggle = page.getByTestId('march-click');
  await page.getByTestId('mode-practice').click();
  await openSongOptions(page);
  await expect(toggle).toBeHidden();
  await page.getByTestId('options-close').click();
  await page.getByTestId('mode-playalong').click();
  await openSongOptions(page);
  await expect(toggle).toBeVisible();
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('options-close').click();
  await page.reload();
  await page.getByTestId('mode-playalong').click();
  await openSongOptions(page);
  await expect(page.getByTestId('march-click')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 360)).toBe(true);
  await page.goto('/#/play/broder-jakob');
  await page.getByTestId('mode-playalong').click();
  await openSongOptions(page);
  await expect(page.getByTestId('march-click')).toHaveCount(0);
});

import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('fife & drum is off by default, shows volume and headphones when on, and a Play along run starts and stops', async ({ page }) => {
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('feature-fifeDrum')).not.toBeChecked();
  await expect(page.getByTestId('drum-volume')).toHaveCount(0);
  await page.getByTestId('feature-fifeDrum').check();
  await expect(page.getByTestId('drum-volume')).toBeVisible();
  await expect(page.getByTestId('drum-headphones')).toBeVisible();
  const box = await page.getByTestId('drum-volume').boundingBox();
  expect(box!.height).toBeGreaterThanOrEqual(44);
  await page.getByTestId('drum-headphones').check();
  await page.getByTestId('settings-close').click();

  await page.goto(`/#/play/${fixture.id}?mode=playalong`);
  await page.getByTestId('start').click();
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(page.getByTestId('start')).toBeEnabled();
});

import type { Page } from '@playwright/test';
import { test, expect } from './base';
import { fixture } from './fixture';

// The key list in "More": one button per playable key with its range and half-thumb count. A pick stores the
// shift under the song id (progress is shared across keys) and keeps "More" open.
const openMore = async (page: Page) => {
  const more = page.getByTestId('more');
  if ((await more.getAttribute('open')) === null) await more.locator('summary').click();
};

test('tapping a key entry sets the shift, stores it by song id and keeps More open', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await openMore(page);
  await expect(page.getByTestId('transpose-out')).toHaveText('As written');
  await expect(page.getByTestId('key-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('key-0')).toContainText('Best key');
  await expect(page.getByTestId('key-2')).toContainText('half-thumb note');
  await page.getByTestId('key-2').click();
  await expect(page.getByTestId('more')).toHaveAttribute('open', '');
  await expect(page.getByTestId('transpose-out')).toHaveText('+2 semitones');
  await expect(page.getByTestId('key-2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('key-0')).toHaveAttribute('aria-pressed', 'false');
  const stored = await page.evaluate((id) => JSON.parse(localStorage.getItem('flute-hero.v1')!).transposes[id], fixture.id);
  expect(stored).toBe(2);
  await page.getByTestId('key-0').click();
  await expect(page.getByTestId('transpose-out')).toHaveText('As written');
  await expect(page.getByTestId('more')).toHaveAttribute('open', '');
});

test('the key list in More fits a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await openMore(page);
  await expect(page.getByTestId('key-0')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const box = await page.getByTestId('key-0').boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(360);
});

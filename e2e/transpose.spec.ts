import type { Page } from '@playwright/test';
import { test, expect } from './base';
import { fixture } from './fixture';

// The key control in "More": up and down change the stored shift, Best key is disabled at the best key,
// and the shift is stored under the song id so progress is shared across keys.
const openMore = async (page: Page) => {
  const more = page.getByTestId('more');
  if ((await more.getAttribute('open')) === null) await more.locator('summary').click();
};

test('key control moves the song and stores the shift by song id', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await openMore(page);
  await expect(page.getByTestId('transpose-out')).toHaveText('As written');
  await expect(page.getByTestId('transpose-best')).toBeDisabled();
  await page.getByTestId('transpose-up').click();
  await openMore(page);
  await page.getByTestId('transpose-up').click();
  await expect(page.getByTestId('transpose-out')).toHaveText('+2 semitones');
  await expect(page.getByTestId('transpose-best')).toBeEnabled();
  const stored = await page.evaluate((id) => JSON.parse(localStorage.getItem('flute-hero.v1')!).transposes[id], fixture.id);
  expect(stored).toBe(2);
  await openMore(page);
  await page.getByTestId('transpose-best').click();
  await openMore(page);
  await expect(page.getByTestId('transpose-out')).toHaveText('As written');
});

test('the key row in More fits a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await openMore(page);
  await expect(page.getByTestId('transpose-best')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('a key change keeps "More" open, and the key controls are labelled buttons', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('more').locator('summary').click();
  await expect(page.getByTestId('transpose-up')).toHaveText('Higher');
  await expect(page.getByTestId('transpose-down')).toHaveText('Lower');
  await page.getByTestId('transpose-up').click();
  await expect(page.getByTestId('transpose-out')).toHaveText('+1 semitone');
  await expect(page.getByTestId('more')).toHaveAttribute('open', '');
});

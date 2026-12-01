import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('record: the played song is recognised and saved under My songs', async ({ page }) => {
  await page.goto('/#/record');
  await page.getByTestId('rec-start').click();
  await page.waitForTimeout((fixture.seconds - 1) * 1000);
  await page.getByTestId('rec-stop').click();
  await expect(page.getByTestId('match-prompt')).toContainText(fixture.title, { timeout: 15_000 });
  // The review shows the recording in lanes, one block per recorded note.
  const lanes = page.getByTestId('rec-lanes');
  await expect(lanes).toBeVisible();
  const n = Number(await lanes.getAttribute('data-notes'));
  expect(n).toBeGreaterThan(0);
  await expect(page.locator('.rec-meta')).toContainText(`${n} notes`);
  expect(await lanes.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true); // no sideways scroll
  await page.getByTestId('match-yes').click();
  const mine = page.locator('h2', { hasText: 'My songs' }).locator('xpath=following-sibling::ul[1]');
  await expect(mine.locator('.song-name', { hasText: fixture.title })).toHaveCount(1);
  const lib = page.locator('h2', { hasText: 'Song library' }).locator('xpath=following-sibling::ul[1]');
  await expect(lib.locator('.song-name', { hasText: fixture.title })).toHaveCount(1); // built-in entry only
});

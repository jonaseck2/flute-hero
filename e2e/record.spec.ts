import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('record: the played song is recognised and saved under Mina låtar', async ({ page }) => {
  await page.goto('/#/record');
  await page.getByTestId('rec-start').click();
  await page.waitForTimeout((fixture.seconds - 1) * 1000);
  await page.getByTestId('rec-stop').click();
  await expect(page.getByTestId('match-prompt')).toContainText(fixture.title, { timeout: 15_000 });
  await page.getByTestId('match-yes').click();
  const mine = page.locator('h2', { hasText: 'Mina låtar' }).locator('xpath=following-sibling::ul[1]');
  await expect(mine.locator('.song-name', { hasText: fixture.title })).toHaveCount(1);
  const lib = page.locator('h2', { hasText: 'Låtbiblioteket' }).locator('xpath=following-sibling::ul[1]');
  await expect(lib.locator('.song-name', { hasText: fixture.title })).toHaveCount(1); // built-in entry only
});

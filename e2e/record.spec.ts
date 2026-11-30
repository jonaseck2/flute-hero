import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

test('record: the played song is recognised', async ({ page }) => {
  await page.goto('/#/record');
  await page.getByTestId('rec-start').click();
  await page.waitForTimeout((fixture.seconds - 1) * 1000);
  await page.getByTestId('rec-stop').click();
  await expect(page.getByTestId('match-prompt')).toContainText(fixture.title, { timeout: 15_000 });
});

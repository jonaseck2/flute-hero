import { test, expect } from '@playwright/test';
import { fixture } from './fixture';

// Runs in the 'silent' project: the fake microphone plays 10 s of silence.
test('practice: a silent microphone shows the waiting hint, then the microphone hint', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  const wait = page.getByTestId('practice-wait');
  await expect(wait).toBeVisible({ timeout: 3500 });
  await expect(wait).toContainText('Waiting for');
  await expect(wait).toContainText("Can't hear you", { timeout: 4000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(wait).toBeHidden();
});

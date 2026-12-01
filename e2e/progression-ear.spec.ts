import { test, expect } from './base';

/**
 * Ear mode closed loop. The screen draws its echo item from Date.now() % 100000, so the spec pins Date.now to 1 and the
 * 'ear' project's WAV (rung 0, seed 1, after 6.5 s of silence for the synth) is the right answer.
 */
test.use({ viewport: { width: 360, height: 740 } });

test('ear: the fake player echoes the rung-0 item and the result shows a completed item', async ({ page }) => {
  await page.addInitScript(() => {
    Date.now = () => 1;
  });
  await page.goto('/#/ear');
  await page.getByTestId('ear-start').click();
  await expect(page.getByTestId('ear-result')).toBeVisible({ timeout: 40_000 });
  await expect(page.getByTestId('ear-result')).toContainText('Got it');
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!));
  expect(s.progression.evidence.E1.recent).toBe('1');
  expect(s.progression.earRung).toBe(1);
});

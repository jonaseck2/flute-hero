import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

const RUN_MS = (fixture.seconds + 12) * 1000;

// Play along follows the player (plan 2026-12-01-play-along-follow). The fake microphone plays the
// fixture at 100 %; Easy starts at 70 %. With Follow me on, the song catches up and the run scores.
test('Follow me: Easy starts at 70 %, follows a 100 % player and scores', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await page.getByTestId('mode-playalong').click();
  await openSongOptions(page);
  await expect(page.getByTestId('follow-tempo')).toBeChecked();
  await page.getByTestId('options-close').click();
  await page.getByTestId('start').click();
  const stage = page.locator('.stage');
  await expect(stage).toHaveAttribute('data-tempo', /\d+/, { timeout: 10_000 });
  await expect.poll(async () => Number(await stage.getAttribute('data-tempo')), { timeout: RUN_MS }).toBeGreaterThanOrEqual(90);
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: RUN_MS });
  expect(Number(await page.getByTestId('stars').innerText())).toBeGreaterThanOrEqual(2);
});

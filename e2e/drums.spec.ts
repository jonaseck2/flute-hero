import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// Own Playwright project ('drums'): the fake microphone plays the song (first note 4 beats after the click)
// with field drums mixed in at -10 dB (make-wav.ts, DRUM_MIX_DB). The looping WAV is not in sync with the app's own
// drum schedule, so the app masks frames without a WAV hit and leaves the WAV's hits unmasked: a worst case for alignment.
// That is why the bar is 2 stars and not the Task 3 bar of 0 missed and 0 extra.
const RUN_MS = (fixture.seconds + 12) * 1000;

test('Fife & drum on, no headphones: Play along at 100 % still earns at least 2 stars', async ({ page }) => {
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await page.getByTestId('feature-fifeDrum').check();
  await expect(page.getByTestId('drum-headphones')).not.toBeChecked();
  await page.getByTestId('settings-close').click();

  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await page.getByTestId('mode-playalong').click();
  await openSongOptions(page);
  await page.locator('#tempo').fill('100');
  await page.getByTestId('options-close').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: RUN_MS });
  const stars = await page.getByTestId('stars').textContent();
  expect(Number(stars)).toBeGreaterThanOrEqual(2);
});

test('Fife & drum off: the drum volume control is absent', async ({ page }) => {
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('feature-fifeDrum')).not.toBeChecked();
  await expect(page.getByTestId('drum-volume')).toHaveCount(0);
});

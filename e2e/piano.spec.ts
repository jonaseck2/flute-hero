import { test, expect } from './base';
import { fixture } from './fixture';

// Runs in the 'piano' project: the fake microphone is a synthesised piano 43 cents flat, first the four setup keys, then the song.
test('piano: choose it, tune with four keys, play the whole song with the keyboard', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await page.getByTestId('instrument-piano').click();
  await page.getByTestId('piano-start').click();
  await expect(page.getByTestId('piano-line')).toContainText('Key 1 of 4');
  await page.screenshot({ path: 'test-results/piano-setup.png' });
  await expect(page.getByTestId('piano-done')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('piano-line')).toContainText('cents flat');
  const cents = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!).settings.pianoCents);
  expect(Math.abs(cents + 43)).toBeLessThanOrEqual(10);
  await page.getByTestId('piano-done').click();
  // The recorder's own rows are gone, the setup can be opened again.
  await expect(page.getByTestId('tuner-link')).toHaveCount(0);
  await expect(page.getByTestId('feature-tone')).toHaveCount(0);
  await expect(page.getByTestId('piano-setup-open')).toBeVisible();
  await page.getByTestId('settings-close').click();

  await page.goto(`/#/play/${fixture.id}`);
  await expect(page.getByTestId('recorder-chip')).toHaveText('Piano');
  await page.getByTestId('level-hard').click();
  await page.getByTestId('mode-practice').click();
  await expect(page.getByTestId('keyboard')).toBeHidden();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('keyboard')).toBeVisible();
  await expect(page.locator('.key.next')).toHaveCount(1);
  await expect(page.getByTestId('fingering')).toHaveCount(0);
  await page.waitForTimeout(9000);
  await page.screenshot({ path: 'test-results/piano-play.png' });
  const box = (await page.getByTestId('keyboard').boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(844);
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: 90_000 });
  // A piano run leaves the recorder's skill evidence and note stats alone.
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!));
  expect(data.noteStats ?? {}).toEqual({});
});

test('piano without a tuning: Start asks for the four keys first, and Skip lets the player go on', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('flute-hero.v1')) localStorage.setItem('flute-hero.v1', JSON.stringify({ settings: { instrument: 'piano' } }));
  });
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('start').click();
  await page.getByTestId('piano-skip').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('keyboard')).toBeVisible();
});

test('piano switched off: not offered, and the recorder is used', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('flute-hero.v1')) localStorage.setItem('flute-hero.v1', JSON.stringify({ settings: { instrument: 'piano', features: { piano: false } } }));
  });
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('instrument-soprano')).toBeVisible();
  await expect(page.getByTestId('instrument-piano')).toHaveCount(0);
});

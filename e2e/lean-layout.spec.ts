import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// Song screen on a phone: level, mode, Listen, Start and the lanes fit in the first screen. Rare controls sit in
// the options sheet behind the ⋯ button, and the recorder is an app setting only.
test('song screen at 390 x 844: Start and the lanes are in the first viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  const start = (await page.getByTestId('start').boundingBox())!;
  expect(start.y + start.height, `Start bottom ${start.y + start.height}`).toBeLessThanOrEqual(844);
  const lanes = (await page.locator('canvas.lanes').boundingBox())!;
  expect(lanes.y, `lanes top ${lanes.y}`).toBeLessThan(500);
  expect(lanes.height, `lanes height ${lanes.height}`).toBeGreaterThan(150);
  expect(lanes.y + 150, 'at least 150 px of lanes above the fold').toBeLessThanOrEqual(844);
});

test('song screen at 360 px has no sideways scroll, with a long title the options button stays on screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(360);
  await page.evaluate(() => { document.querySelector('.song-title')!.textContent = 'A very long song title that goes on and on and on and on'; });
  const opt = (await page.getByTestId('song-options').boundingBox())!;
  expect(opt.x + opt.width).toBeLessThanOrEqual(360);
});

test('rare controls are not on the song screen, they are in the options sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  for (const id of ['together-solo', 'mode-harmony', 'transpose-out', 'follow-tempo', 'concert-open', 'goal-chart']) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await expect(page.locator('[data-testid^="song-instrument-"]')).toHaveCount(0);
  await openSongOptions(page);
  const sheet = page.getByTestId('song-options-sheet');
  for (const id of ['together-solo', 'mode-harmony', 'transpose-out', 'concert-open', 'song-phrases', 'song-share']) {
    await expect(sheet.getByTestId(id)).toHaveCount(1);
  }
  await page.getByTestId('options-close').click();
  await expect(sheet).toHaveCount(0);
  await openSongOptions(page);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('a recorder other than soprano shows as a chip, set in Settings only', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('recorder-chip')).toHaveCount(0);
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await page.getByTestId('instrument-alto').click();
  await page.getByTestId('settings-close').click();
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('recorder-chip')).toBeVisible();
  await expect(page.locator('[data-testid^="song-instrument-"]')).toHaveCount(0);
});

test('Take turns chosen in the sheet hides the mode row, Solo brings it back', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('mode-practice')).toBeVisible();
  await openSongOptions(page);
  await page.getByTestId('together-turns').click();
  await page.getByTestId('options-close').click();
  await expect(page.getByTestId('mode-practice')).toBeHidden();
  await openSongOptions(page);
  await page.getByTestId('together-solo').click();
  await page.getByTestId('options-close').click();
  await expect(page.getByTestId('mode-practice')).toBeVisible();
});

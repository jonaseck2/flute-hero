import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// The two-clean-passes rule is covered offline in tests/loop/phrases.loop.test.ts. The looping fake
// microphone cannot be synchronised with a pass, so e2e checks the screens and the links only.
test('phrases: the song options open the phrase screen, a step opens its loop, and the screen fits 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await openSongOptions(page);
  const link = page.getByTestId('song-phrases');
  if ((await link.count()) === 0) test.skip(true, 'the fixture song has a single phrase');
  await link.click();
  await expect(page.getByTestId('phrase-steps')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByTestId('phrase-0').click();
  await expect(page.getByTestId('loop-info')).toBeVisible();
  await expect(page).toHaveURL(/bars=0-/);
});

test('phrases: a switched-off feature shows no link and the route falls back to the list', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('flute-hero.v1')) return;
    localStorage.setItem('flute-hero.v1', JSON.stringify({ settings: { features: { phrases: false } } }));
  });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await openSongOptions(page);
  await expect(page.getByTestId('song-phrases')).toHaveCount(0);
  await page.goto(`/#/phrases/${fixture.id}`);
  await expect(page.getByTestId('phrase-steps')).toHaveCount(0);
});

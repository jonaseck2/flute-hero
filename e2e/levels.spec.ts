import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

const RUN_MS = (fixture.seconds + 12) * 1000;

test('easy play-along: legend during the run, stars, score and one leaderboard row at the end', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await page.getByTestId('mode-playalong').click();
  // The fake microphone plays the song at 100 %. Easy defaults to 70 %, so match the tempo.
  await openSongOptions(page);
  await page.locator('#tempo').fill('100');
  await page.getByTestId('options-close').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('fingering')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('fingering').locator('svg *').first()).toBeAttached(); // a drawn diagram, not an empty svg
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: RUN_MS });
  expect(Number((await page.getByTestId('end-score').innerText()).replace(/\D/g, ''))).toBeGreaterThan(0);
  await expect(page.getByTestId('lb-row')).toHaveCount(1);
});

test('staff toggle hides and shows the staff', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-medium').click();
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  const staff = page.getByTestId('staff');
  await expect(staff).toBeVisible({ timeout: 10_000 });
  await page.getByTestId('staff-toggle').click();
  await expect(staff).toBeHidden();
  await page.getByTestId('staff-toggle').click();
  await expect(staff).toBeVisible();
});

test('hard shows no fingering legend during a run', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-hard').click();
  await page.getByTestId('mode-playalong').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('staff-toggle')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('fingering')).toHaveCount(0);
});

// The two-clean-passes rule is covered by LoopCounter in tests/ui/playModel.test.ts.
// The looping fake microphone cannot be synchronised with a pass here, so e2e checks the loop screen only.
test('practice loop: the bar-range link opens the loop screen without mode choice', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice&bars=0-4`);
  await expect(page.getByTestId('loop-info')).toBeVisible();
  await expect(page.getByTestId('mode-playalong')).toHaveCount(0);
  await expect(page.getByTestId('start')).toBeVisible();
});

test('settings: weekly goal days persist and show in the week ring', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('flute-hero.v1')) return;
    const d = new Date();
    const p = (n: number): string => String(n).padStart(2, '0');
    const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    localStorage.setItem('flute-hero.v1', JSON.stringify({ practiceSeconds: { [today]: 3600 } }));
  });
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await page.getByTestId('goal-days').selectOption('3');
  await page.reload();
  await expect(page.getByTestId('week-ring')).toHaveText(/\b3\b/);
});

test('phone width 360: list, song and end screen do not scroll sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const noSideScroll = async (): Promise<void> => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  };
  await page.goto('/#/');
  await expect(page.getByTestId(`song-${fixture.id}`)).toBeVisible();
  await noSideScroll();
  await page.goto(`/#/play/${fixture.id}`);
  await expect(page.getByTestId('start')).toBeVisible();
  await noSideScroll();
  await page.getByTestId('level-easy').click();
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: RUN_MS });
  await noSideScroll();
});

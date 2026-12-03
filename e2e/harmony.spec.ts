import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// Second harmony: the app plays the melody (page audio), the fake microphone plays part 2. The '@harmony' test has its
// own Playwright project; the 'off' test runs in 'clean'.
const KEY = 'flute-hero.v1';
const RUN_MS = (fixture.seconds * 3 + 30) * 1000;

test('@harmony Second part: part 2 from the lanes earns at least 2 stars and touches no solo data', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await openSongOptions(page);
  await page.getByTestId('mode-harmony').click();
  await expect(page.getByTestId('harmony-out-headphones')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('harmony-out-speaker')).toBeVisible();
  await page.locator('#tempo').fill('100');
  await page.getByTestId('options-close').click();
  const solo = (): Promise<unknown> => page.evaluate((k) => {
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    return { runs: v.runs ?? {}, mastery: v.mastery ?? null };
  }, KEY);
  const before = await solo();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('harmony-stars')).toBeAttached({ timeout: RUN_MS });
  expect(Number(await page.getByTestId('harmony-stars').textContent())).toBeGreaterThanOrEqual(2);
  expect(await solo()).toEqual(before);
  const keys = await page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k) ?? '{}').togetherRuns ?? {}), KEY);
  expect(keys.some((x) => x.endsWith(':easy:harmony'))).toBe(true);
});

test('with secondHarmony off there is no Second part choice', async ({ page }) => {
  await page.addInitScript((k) => {
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, settings: { ...(v.settings ?? {}), features: { ...(v.settings?.features ?? {}), secondHarmony: false } } }));
  }, KEY);
  await page.goto(`/#/play/${fixture.id}`);
  await expect(page.getByTestId('start')).toBeVisible();
  await openSongOptions(page);
  await expect(page.getByTestId('mode-harmony')).toHaveCount(0);
});

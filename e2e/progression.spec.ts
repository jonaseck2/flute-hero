import { test, expect } from './base';
import { LIBRARY } from '../src/library/songs';

/**
 * Closed loop for the progression screens. The 'path' project's fake microphone plays station 1's first exercise (ex-1-1)
 * as the virtual player renders it. Each test starts on a fresh store, so each test is one player.
 */
test.use({ viewport: { width: 360, height: 740 } });

const store = (page: import('@playwright/test').Page) => page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!));

async function playExercise(page: import('@playwright/test').Page, listenFirst: boolean): Promise<void> {
  await page.goto('/#/play/ex-1-1');
  await page.getByTestId('level-medium').click();
  await page.getByTestId('mode-practice').click();
  if (listenFirst) {
    await page.getByTestId('listen').click();
    await page.getByTestId('listen').click(); // stop: the microphone opens only when the synth is silent
  }
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toHaveText('3', { timeout: 40_000 });
}

test.describe('the path loop', () => {
  test.use({ welcome: true });

  test('welcome, Follow the path, one exercise at Medium stamps station 1 and moves You are here to 2', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('welcome-path').click();
    await expect(page.getByTestId('station-1').getByTestId('here')).toBeVisible();
    await expect(page.getByTestId('stamp-1')).toHaveCount(0);

    await page.goto('/#/play/ex-1-1');
    await page.getByTestId('level-medium').click();
    await page.getByTestId('mode-practice').click();
    await page.getByTestId('start').click();
    await expect(page.getByTestId('stars')).toHaveText('3', { timeout: 40_000 });
    await expect(page.getByTestId('stamp-new')).toContainText('Station 1');

    await page.goto('/#/path');
    await expect(page.getByTestId('station-2').getByTestId('here')).toBeVisible();
    await expect(page.getByTestId('station-1').getByTestId('here')).toHaveCount(0);
    await expect(page.getByTestId('stamp-1')).toBeVisible();
  });
});

test.describe('Listen', () => {
  test('a run after Listen records no E2 evidence', async ({ page }) => {
    await playExercise(page, true);
    const listened = await store(page);
    expect(listened.progression.evidence.E2).toBeUndefined();
    expect(listened.progression.evidence.N1).toBeDefined(); // the run itself was recorded
    // The default persona 'free' completed station 1: the stamp is stored, the end screen shows none.
    expect(listened.progression.stamps['1']).toBeDefined();
    await expect(page.getByTestId('stamp-new')).toHaveCount(0);
  });

  test('a run without Listen records E2 evidence', async ({ page }) => {
    await playExercise(page, false);
    const direct = await store(page);
    expect(direct.progression.evidence.E2).toBeDefined();
    expect(direct.progression.evidence.E2.n).toBeGreaterThan(0);
  });
});

test('progression off: no welcome, no tabs, no stamp after a run, home is the plain song list', async ({ page }) => {
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ settings: { features: { progression: false } } }));
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Song library' })).toBeVisible();
  await expect(page.getByTestId('welcome-path')).toHaveCount(0);
  await expect(page.getByTestId('tab-songs')).toHaveCount(0);
  const ids = await page.locator('[data-testid^="song-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(ids.sort()).toEqual(LIBRARY.map((s) => `song-${s.id}`).sort());

  await page.goto('/#/play/ex-1-1');
  await page.getByTestId('level-medium').click();
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toHaveText('3', { timeout: 40_000 });
  await expect(page.getByTestId('stamp-new')).toHaveCount(0);
  const s = await store(page);
  expect(s.progression?.evidence ?? {}).toEqual({});
  expect(s.progression?.stamps ?? {}).toEqual({});
});

test.describe('360 px', () => {
  test.use({ welcome: true });
  const noSidewaysScroll = (page: import('@playwright/test').Page) =>
    page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

  test('welcome, path and explore do not scroll sideways', async ({ page }) => {
    await page.goto('/#/welcome');
    await expect(page.getByTestId('welcome-path')).toBeVisible();
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.getByTestId('welcome-path').click();
    await expect(page.getByTestId('station-13')).toBeVisible();
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.goto('/#/path');
    await expect(page.getByTestId('station-13')).toBeVisible();
    expect(await noSidewaysScroll(page)).toBe(true);
    await page.goto('/#/explore');
    await expect(page.getByTestId('explore-place')).toBeVisible();
    expect(await noSidewaysScroll(page)).toBe(true);
  });
});

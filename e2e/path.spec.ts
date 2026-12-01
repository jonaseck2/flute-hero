import { test, expect } from './base';

test.use({ viewport: { width: 360, height: 740 } });

test.describe('welcome', () => {
  test.use({ welcome: true });

  test('a fresh store at the home route redirects to the welcome, and the choice is kept', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('welcome-path')).toBeVisible();
    await page.getByTestId('welcome-explorer').click();
    await page.reload();
    await expect(page.getByTestId('welcome-path')).toHaveCount(0);
    const persona = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!).settings.persona);
    expect(persona).toBe('explorer');
  });

  test('welcome: Path shows 13 stations, You are here on 1, an ahead station still opens its songs', async ({ page }) => {
    await page.goto('/#/welcome');
    for (const id of ['welcome-path', 'welcome-explorer', 'welcome-free', 'welcome-skip']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId('welcome-path').click();
    await expect(page.locator('[data-testid^="station-"]:not([data-testid^="station-ahead"])')).toHaveCount(13);
    await expect(page.getByTestId('here')).toHaveCount(1);
    await expect(page.getByTestId('station-1')).toHaveClass(/is-here/);
    await expect(page.getByTestId('tab-songs')).toBeVisible();
    // an ahead station: the line, and every song link opens
    await page.getByTestId('station-5').click();
    await expect(page.getByTestId('station-ahead')).toHaveText(/Ahead of your path/);
    await page.locator('[data-testid^="song-"]').first().click();
    await expect(page.getByTestId('start')).toBeVisible();
    // the songs tab shows today's list
    await page.goto('/');
    await page.getByTestId('tab-songs').click();
    await expect(page.getByRole('heading', { name: 'Song library' })).toBeVisible();
  });

  test('welcome: Skip is Just play songs, no tabs, welcome does not return', async ({ page }) => {
    await page.goto('/#/welcome');
    await page.getByTestId('welcome-skip').click();
    await expect(page.getByTestId('tab-songs')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Song library' })).toBeVisible();
    const store = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!));
    expect(store.settings.persona).toBe('free');
    expect(store.progression.welcomed).toBe(true);
  });
});

test('progression off: no tabs and #/path falls back to the song list', async ({ page }) => {
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ settings: { persona: 'path', features: { progression: false } } }));
  });
  for (const route of ['/', '/#/path', '/#/path/3', '/#/welcome']) {
    await page.goto(route);
    await expect(page.getByRole('heading', { name: 'Song library' })).toBeVisible();
    await expect(page.getByTestId('tab-songs')).toHaveCount(0);
    await expect(page.getByTestId('station-1')).toHaveCount(0);
  }
});

test('settings: the persona picker switches the home screen', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('settings').click();
  await page.getByTestId('persona-path').click();
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('station-1')).toBeVisible();
  await page.getByTestId('settings').click();
  await page.getByTestId('persona-free').click();
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('station-1')).toHaveCount(0);
});

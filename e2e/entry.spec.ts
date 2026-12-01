import { test, expect } from '@playwright/test';

test('note entry: tap lengths and keys, save, the song is in My songs and opens in the editor', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/#/');
  await page.getByTestId('new-song').click();
  await expect(page.getByTestId('entry-save')).toBeDisabled();
  await page.getByTestId('entry-key-67').click();
  await page.getByTestId('entry-key-69').click();
  await page.getByTestId('entry-len-2').click();
  await page.getByTestId('entry-key-71').click();
  await page.getByTestId('entry-key-72').click();
  await page.getByTestId('entry-undo').click();
  await expect(page.getByTestId('entry-count')).toHaveText('3 notes');
  // No horizontal scroll at 360 px.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  // Every key is a tap target of at least 44 px.
  for (const m of [60, 67, 72, 86]) {
    expect((await page.getByTestId(`entry-key-${m}`).boundingBox())!.width).toBeGreaterThanOrEqual(44);
  }
  await page.getByTestId('entry-title').fill('Entered tune');
  await page.getByTestId('entry-save').click();
  await expect(page.getByText('Entered tune')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!).songs[0]);
  expect(saved).toMatchObject({ title: 'Entered tune', source: 'recorded', origin: 'editor' });
  expect(saved.notes).toEqual([{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 1 }, { midi: 71, beat: 2, beats: 2 }]);
  await page.getByTestId(`edit-${saved.id}`).click();
  await expect(page.getByTestId('entry-count')).toHaveText('3 notes');
  await page.goto(`/#/entry/${saved.id}`);
  await expect(page.getByTestId('entry-count')).toHaveText('3 notes');
});

test('songEntry off: no New song button and #/entry shows the list', async ({ page }) => {
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, JSON.stringify({ settings: { features: { songEntry: false } } }));
  });
  await page.goto('/#/entry');
  await expect(page.getByTestId('record')).toBeVisible();
  await expect(page.getByTestId('new-song')).toHaveCount(0);
  await expect(page.getByTestId('entry-save')).toHaveCount(0);
});

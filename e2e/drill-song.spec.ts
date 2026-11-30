import { test, expect } from '@playwright/test';
import { fixture } from './fixture';
import { source, weakRun } from './drill-fixture';

// Runs in the 'drill' Playwright project: the fake microphone plays the song, then its transition drill, on a loop.
test('a song drill opens from the offer, reaches drill-done and stores nothing', async ({ page }) => {
  test.setTimeout(300_000);
  const seed = JSON.stringify({ noteStats: { [source.id]: [weakRun(), weakRun(), weakRun()] } });
  await page.addInitScript((s) => {
    if (!localStorage.getItem('flute-hero.v1')) localStorage.setItem('flute-hero.v1', s);
  }, seed);
  expect(source.id).toBe(fixture.id);
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: 150_000 });
  const offer = page.getByTestId('drill-offer');
  await expect(offer).toHaveText(/^30 s drill · .+ → .+$/);
  const snap = () => page.evaluate((id) => {
    const d = JSON.parse(localStorage.getItem('flute-hero.v1')!);
    return JSON.stringify({ noteStats: d.noteStats[id], progress: d.progress ?? null, mastery: d.mastery ?? null, runs: d.runs ?? null, levels: d.levels ?? null });
  }, source.id);
  const before = await snap();
  await offer.click();
  await expect(page.getByTestId('drill-info')).toBeVisible();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('drill-done')).toBeVisible({ timeout: 200_000 });
  await expect(page.getByTestId('drill-to-song')).toBeVisible();
  expect(await snap()).toBe(before);
});

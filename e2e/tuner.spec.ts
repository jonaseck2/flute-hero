import { test, expect } from './base';
import { fixture } from './fixture';

test('tuner: shows the first written note of the playing fixture, with the needle in tune', async ({ page }) => {
  await page.goto('/#/tuner');
  await page.getByTestId('tuner-start').click();
  // The fake microphone loops the WAV, so the first note comes round again.
  await expect(page.getByTestId('tuner-note')).toHaveText(fixture.firstNote, { timeout: 60_000 });
  // The clean render is in tune: the needle must be green at least once.
  await expect(page.getByTestId('tuner-needle')).toHaveAttribute('data-zone', 'in', { timeout: 60_000 });
});

test('tuner: the reference tone disables its button for about 2 s', async ({ page }) => {
  await page.goto('/#/tuner');
  await page.getByTestId('tuner-start').click();
  const ref = page.getByTestId('tuner-ref');
  const t0 = Date.now();
  await ref.click();
  await expect(ref).toBeDisabled();
  await expect(ref).toBeEnabled({ timeout: 6000 });
  const ms = Date.now() - t0;
  expect(ms).toBeGreaterThan(1500);
  expect(ms).toBeLessThan(4500);
});

// Final review 2026-12-02: Start tapped during the tone attached the mic to the speaker's note.
test('tuner: Start waits while the reference tone plays', async ({ page }) => {
  await page.goto('/#/tuner');
  const start = page.getByTestId('tuner-start');
  await page.getByTestId('tuner-ref').click();
  await expect(start).toBeDisabled();
  await expect(start).toBeEnabled({ timeout: 6000 });
});

test('feature-tuner off: no tuner link and #/tuner shows the song list', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('flute-hero.v1')) {
      localStorage.setItem('flute-hero.v1', JSON.stringify({ settings: { features: { tuner: false } } }));
    }
  });
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('feature-tuner')).not.toBeChecked();
  await expect(page.getByTestId('tuner-link')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.goto('/#/tuner');
  await expect(page.getByTestId(`song-${fixture.id}`)).toBeVisible();
  await expect(page.getByTestId('tuner-start')).toHaveCount(0);
});

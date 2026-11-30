import { test, expect } from '@playwright/test';
import { fixture } from './fixture';
import { LIBRARY } from '../src/library/songs';

test('tone line after a run; three sharp runs offer the air drill, which opens the needle', async ({ page }) => {
  const song = LIBRARY.find((s) => s.id === fixture.id)!;
  const sharp = song.notes.map((n, i) => ({
    midi: n.midi, prevMidi: i > 0 ? song.notes[i - 1]!.midi : null, grade: 'perfect',
    cents: 40, wobble: 2, clean: false, dtMs: null, beats: n.beats,
  }));
  const seed = JSON.stringify({ noteStats: { [song.id]: [sharp, sharp, sharp] } });
  await page.addInitScript((s) => {
    if (!localStorage.getItem('flute-hero.v1')) localStorage.setItem('flute-hero.v1', s);
  }, seed);
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('tone-line')).toHaveText(/^Tone: \d+ % clean$/);
  const offer = page.getByTestId('drill-offer');
  await expect(offer).toHaveText(/^30 s drill · Long tone: /);
  await offer.click();
  await expect(page.getByTestId('air-needle')).toBeVisible();
  await expect(page.getByTestId('air-status')).toBeVisible();
});

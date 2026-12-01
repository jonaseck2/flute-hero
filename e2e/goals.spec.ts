import type { Page } from '@playwright/test';
import { test, expect } from './base';
import { fixture } from './fixture';
import { testSong } from './make-wav';
import { songToActions } from '../tests/helpers/enterSong';
import { runOffline, trackOffline } from '../tests/helpers/offline';

// Closed loop for the "Your goals" features (goals plan, Task 9). The fake microphone plays the pinned
// test song (e2e/make-wav.ts), and each test measures what the app did with it.
const RUN_MS = (fixture.seconds + 12) * 1000;
const KEY = 'flute-hero.v1';
const store = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);

async function enterTestSong(page: Page, title: string): Promise<void> {
  await page.goto('/#/entry');
  await page.getByTestId('entry-title').fill(title);
  await page.getByTestId('entry-bpm').fill(String(testSong.bpm));
  await page.getByTestId('entry-pickup').fill(String(testSong.pickupBeats));
  for (const a of songToActions(testSong.notes)) {
    if (a.t === 'note') await page.getByTestId(`entry-key-${a.midi}`).click();
    else if (a.t === 'length') await page.getByTestId(`entry-len-${Math.abs(a.beats - 1 / 3) < 1e-9 ? '1/3' : a.beats}`).click();
    else await page.getByTestId(`entry-${a.t}`).click();
  }
  await expect(page.getByTestId('entry-count')).toHaveText(`${testSong.notes.length} notes`);
  await page.getByTestId('entry-save').click();
}

test('(a) enter the test song in the editor, play it in Practice: 3 stars', async ({ page }) => {
  await enterTestSong(page, 'Entered copy');
  const saved = (await store(page)).songs[0];
  expect(saved).toMatchObject({ title: 'Entered copy', source: 'recorded', origin: 'editor' });
  expect(saved.notes.map((n: { midi: number; beat: number; beats: number }) => [n.midi, Math.round(n.beat * 12), Math.round(n.beats * 12)])).toEqual(
    testSong.notes.map((n) => [n.midi, Math.round(n.beat * 12), Math.round(n.beats * 12)]),
  );
  await page.goto(`/#/play/${saved.id}?mode=practice`);
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: RUN_MS });
  await expect(page.getByTestId('stars')).toHaveText('3');
});

for (const [file, origin, mime] of [['song.mid', 'midi', 'audio/midi'], ['song.musicxml', 'musicxml', 'application/xml']] as const) {
  test(`(b) import ${file}: the saved song has the fixture's note count`, async ({ page }) => {
    await page.goto('/#/entry');
    await page.getByTestId('entry-import').click();
    await page.getByTestId('import-file').setInputFiles({ name: file, mimeType: mime, buffer: (await import('node:fs')).readFileSync(`test-results/fixtures/${file}`) });
    await page.getByTestId('import-open').click();
    await expect(page.getByTestId('entry-count')).toHaveText(`${fixture.notes} notes`);
    await page.getByTestId('entry-save').click();
    const saved = (await store(page)).songs[0];
    expect(saved.origin).toBe(origin);
    expect(saved.notes.length).toBe(fixture.notes);
  });
}

test('(d) transpose +2, then Best key: back to as written', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  const more = page.getByTestId('more');
  const open = async () => { if ((await more.getAttribute('open')) === null) await more.locator('summary').click(); };
  await open();
  await page.getByTestId('transpose-up').click();
  await open();
  await page.getByTestId('transpose-up').click();
  await expect(page.getByTestId('transpose-out')).toHaveText('+2 semitones');
  await open();
  await page.getByTestId('transpose-best').click();
  await open();
  await expect(page.getByTestId('transpose-out')).toHaveText('As written');
});

test('(e) concert: duration, notes found in the recording, share falls back to a download', async ({ page }) => {
  // Hard runs at tempo 1, the speed of the fake microphone's performance.
  await page.addInitScript(([k, id]) => {
    if (localStorage.getItem(k!)) return;
    localStorage.setItem(k!, JSON.stringify({ levels: { [id!]: 'hard' } }));
  }, [KEY, fixture.id]);
  await page.goto(`/#/concert/${fixture.id}`);
  await page.getByTestId('concert-start').click();
  await expect(page.getByTestId('concert-next-note')).toBeVisible();
  const started = Date.now();
  await expect(page.getByTestId('concert-stars')).toBeAttached({ timeout: RUN_MS });
  const wallS = (Date.now() - started) / 1000;
  await page.getByTestId('concert-listen').click();
  const playback = page.getByTestId('concert-playback');
  await expect(playback).toBeAttached();
  const duration = Number(await playback.getAttribute('data-duration'));
  // The run is the wall-clock time from the start to the end view. The fixture's 2.5 s tail is not recorded:
  // a concert stops 0.9 s after the last note.
  console.log(`concert: data-duration ${duration.toFixed(2)} s, run ${wallS.toFixed(2)} s, fixture ${fixture.seconds.toFixed(2)} s`);
  expect(Math.abs(duration - wallS)).toBeLessThanOrEqual(1);

  // Decode the stored recording in the page, then run the app's own analyseFrame and NoteTracker over it.
  const { rate, b64 } = await page.evaluate(async (src) => {
    const ctx = new AudioContext();
    const buf = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
    const ch = buf.getChannelData(0);
    const bytes = new Uint8Array(ch.buffer, ch.byteOffset, ch.byteLength);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { rate: buf.sampleRate, b64: btoa(bin) };
  }, await playback.evaluate((a) => (a as HTMLAudioElement).currentSrc || (a as HTMLAudioElement).src));
  const raw = Buffer.from(b64, 'base64');
  const audio = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const onsets = trackOffline(runOffline(audio, rate)).filter((e) => e.type === 'onset') as { type: 'onset'; t: number; midi: number }[];
  // In order: each note is found as the next onset of its pitch after the previous match.
  let at = 0;
  let found = 0;
  for (const n of testSong.notes) {
    const i = onsets.findIndex((o, j) => j >= at && o.midi === n.midi);
    if (i >= 0) { found++; at = i + 1; }
  }
  const pct = found / testSong.notes.length;
  console.log(`concert: ${found}/${testSong.notes.length} notes found (${(pct * 100).toFixed(1)} %), ${onsets.length} onsets`);
  expect(pct).toBeGreaterThanOrEqual(0.9);

  await page.goto(`/#/concert/${fixture.id}`);
  const share = page.getByTestId('concert-list').locator('[data-testid^="concert-share-"]');
  const [download] = await Promise.all([page.waitForEvent('download'), share.click()]);
  expect(download.suggestedFilename()).toMatch(/^concert-.*\.(webm|m4a)$/);
});

test('(f) with the six goal features off none of their controls render', async ({ page }) => {
  await page.addInitScript(([k]) => {
    if (localStorage.getItem(k!)) return;
    const off = { songEntry: false, goals: false, phrases: false, transpose: false, marchDrills: false, concert: false };
    localStorage.setItem(k!, JSON.stringify({ settings: { features: off } }));
  }, [KEY]);
  await page.goto('/#/');
  await expect(page.getByTestId('record')).toBeVisible();
  for (const id of ['new-song', `goal-pin-${fixture.id}`, `phrases-${fixture.id}`, `concert-${fixture.id}`, 'quick-drill']) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await expect(page.locator('[data-testid^="goal-pin-"]')).toHaveCount(0);
  await page.goto('/#/entry');
  await expect(page.getByTestId('entry-save')).toHaveCount(0);
  await page.goto(`/#/phrases/${fixture.id}`);
  await expect(page.getByTestId('phrase-0')).toHaveCount(0);
  await page.goto(`/#/concert/${fixture.id}`);
  await expect(page.getByTestId('concert-start')).toHaveCount(0);
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('more').locator('summary').click();
  await expect(page.getByTestId('transpose-up')).toHaveCount(0);
  await page.goto('/#/play/york-fusiliers');
  await page.getByTestId('mode-playalong').click();
  await expect(page.getByTestId('march-click')).toHaveCount(0);
});

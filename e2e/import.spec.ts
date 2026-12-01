import { test, expect } from '@playwright/test';
import { LIBRARY } from '../src/library/songs';
import { writeMidi, writeSmf } from '../tests/helpers/writeMidi';
import { writeMusicXml } from '../tests/helpers/writeMusicXml';

const song = LIBRARY.find((s) => s.id === 'blinka-lilla-stjarna') ?? LIBRARY[0]!;
const lattice = (notes: { midi: number; beat: number; beats: number }[]) =>
  notes.map((n) => [n.midi, Math.round(n.beat * 12), Math.round(n.beats * 12)]);

test('import a MIDI file: pick a line, open it in the editor, save a private song', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/#/entry');
  await page.getByTestId('entry-import').click();
  await expect(page.getByTestId('import-sheet')).toBeVisible();
  // Two tracks: the melody, and a second line far below the recorder range.
  const tpq = 480;
  const smf = writeSmf({
    tpq, bpm: song.bpm, timeSig: song.timeSig, keySig: song.keySig,
    tracks: [
      { name: 'Melody', notes: song.notes.map((n) => ({ midi: n.midi, start: Math.round(n.beat * tpq), len: Math.round(n.beats * tpq) })) },
      { name: 'Low', notes: [{ midi: 20, start: 0, len: tpq }, { midi: 100, start: tpq, len: tpq }] },
    ],
  });
  await page.getByTestId('import-file').setInputFiles({ name: 'my-tune.mid', mimeType: 'audio/midi', buffer: Buffer.from(smf) });
  await expect(page.getByTestId('import-line-0')).toHaveText(`Melody — ${song.notes.length} notes`);
  await expect(page.getByTestId('import-line-1')).toHaveText('Low — 2 notes');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByTestId('import-line-1').click();
  await expect(page.getByTestId('import-open')).toBeDisabled();
  await page.getByTestId('import-line-0').click();
  await expect(page.getByTestId('import-listen')).toBeEnabled();
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('import-sheet')).toHaveCount(0);
  await expect(page.getByTestId('entry-count')).toHaveText(`${song.notes.length} notes`);
  await expect(page.getByTestId('entry-title')).toHaveValue('my-tune');
  await page.getByTestId('entry-save').click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('flute-hero.v1')!).songs[0]);
  expect(saved).toMatchObject({ title: 'my-tune', source: 'recorded', origin: 'midi', keySig: song.keySig });
  expect(lattice(saved.notes)).toEqual(lattice(song.notes));
});

test('import a MusicXML file with one line opens it straight away', async ({ page }) => {
  await page.goto('/#/entry');
  await page.getByTestId('entry-import').click();
  const xml = writeMusicXml(song);
  await page.getByTestId('import-file').setInputFiles({ name: 'tune.musicxml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
  await expect(page.getByTestId('import-line-0')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('import-open').click();
  await expect(page.getByTestId('entry-count')).toHaveText(`${song.notes.length} notes`);
});

test('a file with no melody says so', async ({ page }) => {
  await page.goto('/#/entry');
  await page.getByTestId('entry-import').click();
  await page.getByTestId('import-file').setInputFiles({ name: 'broken.mid', mimeType: 'audio/midi', buffer: Buffer.from('MThd garbage') });
  await expect(page.getByTestId('import-status')).toHaveText('No melody found in this file.');
  await expect(page.getByTestId('import-open')).toBeDisabled();
});

test('the editor accepts a second import', async ({ page }) => {
  await page.goto('/#/entry');
  await page.getByTestId('entry-import').click();
  await page.getByTestId('import-file').setInputFiles({ name: 'a.mid', mimeType: 'audio/midi', buffer: Buffer.from(writeMidi(song)) });
  await page.getByTestId('import-open').click();
  await page.getByTestId('entry-import').click();
  await expect(page.getByTestId('import-sheet')).toBeVisible();
});

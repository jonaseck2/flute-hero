import type { Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test, expect } from './base';
import { LIBRARY } from '../src/library/songs';
import { scoreScan } from '../tests/helpers/scanScore';

// Closed loop for the sheet scanner (plan docs/plans/2026-12-02-sheet-scanner-app.md, Task 5). Sheets rendered
// with Verovio from library songs (scan-train/render_fixture.py) go through the real photo field, the browser
// runtime and the real models, into the editor; the saved song is scored against the library song.
// The models are fetched by scripts/fetch-models.sh (CI does it before the build); without them this skips.
const KEY = 'flute-hero.v1';
const store = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY);
const HAVE_MODELS = existsSync('dist/models/seq.onnx') && existsSync('dist/models/staff.onnx');

// One sheet enters from the home Scan button, the other from the editor's Import sheet: both paths a player has.
const FIXTURES = [
  ['scan-blinka.png', 'image/png', 'blinka-lilla-stjarna', 'home'],
  ['scan-joy-photo.jpg', 'image/jpeg', 'joy-to-the-world', 'import'],
] as const;

for (const [file, mime, id, via] of FIXTURES) {
  test(`scan ${file} via ${via}: at least 90 % of the pitches of ${id}`, async ({ page }) => {
    test.skip(!HAVE_MODELS, 'models absent: run scripts/fetch-models.sh before the build');
    const want = LIBRARY.find((s) => s.id === id)!;
    if (via === 'home') {
      await page.goto('/#/');
      await page.getByTestId('home-scan').click();
    } else {
      await page.goto('/#/entry');
      await page.getByTestId('entry-import').click();
    }
    await page.getByTestId('import-photo').setInputFiles({ name: file, mimeType: mime, buffer: readFileSync(`e2e/fixtures/${file}`) });
    await expect(page.getByTestId('import-open')).toBeEnabled({ timeout: 90_000 });
    const lines = await page.locator('[data-testid^="scan-line-"]').count();
    await page.getByTestId('import-open').click();
    await page.getByTestId('entry-save').click();
    const saved = (await store(page)).songs[0];
    expect(saved.origin).toBe('scan');
    const s = scoreScan(saved.notes, want.notes);
    console.log(`SCAN-E2E ${file} pitch ${(100 * s.pitch).toFixed(1)}% length ${(100 * s.length).toFixed(1)}% notes ${s.read}/${s.expected} lines ${lines} timeSig ${saved.timeSig.join('/')} (want ${want.timeSig.join('/')})`);
    expect(s.pitch).toBeGreaterThanOrEqual(0.9);
  });
}

test('home: Scan sits between New song and Record and opens the scan-only sheet', async ({ page }) => {
  await page.goto('/#/');
  const ids = await page.locator('.list-head .head-actions [data-testid]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')));
  expect(ids.filter((i) => ['new-song', 'home-scan', 'record'].includes(i!))).toEqual(['new-song', 'home-scan', 'record']);
  await page.getByTestId('home-scan').click();
  await expect(page).toHaveURL(/#\/scan$/);
  await expect(page.getByTestId('import-photo')).toBeVisible();
  await expect(page.getByTestId('import-file')).toHaveCount(0);
  await expect(page.getByTestId('import-photo')).toBeFocused();
});

test('the photo field is gone with Scan a sheet off', async ({ page }) => {
  await page.addInitScript(([k]) => {
    if (!localStorage.getItem(k!)) localStorage.setItem(k!, JSON.stringify({ settings: { features: { sheetScan: false } } }));
  }, [KEY]);
  await page.goto('/#/');
  await expect(page.getByTestId('new-song')).toBeVisible();
  await expect(page.getByTestId('home-scan')).toHaveCount(0);
  await page.goto('/#/entry');
  await page.getByTestId('entry-import').click();
  await expect(page.getByTestId('import-file')).toBeVisible();
  await expect(page.getByTestId('import-photo')).toHaveCount(0);
  // #/scan with the feature off is a plain editor: no sheet opens by itself.
  await page.goto('/#/scan');
  await expect(page.getByTestId('entry-save')).toBeVisible();
  await expect(page.getByTestId('import-sheet')).toHaveCount(0);
});

test('the game bundle does not carry the scanner runtime', async () => {
  const main = readdirSync('dist/assets').filter((f) => /^main-.*\.js$/.test(f));
  expect(main.length).toBe(1);
  expect(readFileSync(`dist/assets/${main[0]}`, 'utf8')).not.toContain('InferenceSession');
});

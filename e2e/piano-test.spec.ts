import { readFileSync } from 'node:fs';
import { decodeWav } from '../src/poly/wav';
import { test, expect } from './base';

test('piano recording page: prompts a key, records the microphone and saves a WAV', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/piano-test.html');
  await page.locator('#start').click();
  await expect(page.locator('#section')).toContainText('middle C');
  await page.locator('#skip').click(); // the fake microphone plays a recorder song, never middle C
  await expect(page.locator('#section')).toContainText('White keys', { timeout: 5000 });
  await expect(page.locator('#now')).toHaveText('C4', { timeout: 10_000 });
  await expect(page.locator('#keys [data-on=now]')).toHaveCount(1);
  await expect(page.locator('#now')).toHaveText('D4', { timeout: 5000 });
  await page.locator('#stop').click();
  await expect(page.locator('#wav')).toBeEnabled();
  const [wav] = await Promise.all([page.waitForEvent('download'), page.locator('#wav').click()]);
  const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync((await wav.path())!)));
  expect(samples.length / sampleRate).toBeGreaterThan(4);
  expect(samples.reduce((a, v) => Math.max(a, Math.abs(v)), 0)).toBeGreaterThan(0.02); // the fake microphone's song
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

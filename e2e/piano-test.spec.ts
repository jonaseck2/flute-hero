import { readFileSync } from 'node:fs';
import { decodeWav } from '../src/poly/wav';
import { test, expect } from './base';

test('piano recording page: prompts a key, records the microphone and saves WAV and script', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/piano-test.html');
  await page.locator('#start').click();
  await expect(page.locator('#now')).toHaveText('C4', { timeout: 10_000 });
  await expect(page.locator('#keys [data-on=now]')).toHaveCount(1);
  await expect(page.locator('#now')).toHaveText('C♯4', { timeout: 5000 });
  await page.locator('#stop').click();
  await expect(page.locator('#wav')).toBeEnabled();
  const [wav] = await Promise.all([page.waitForEvent('download'), page.locator('#wav').click()]);
  const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync((await wav.path())!)));
  expect(samples.length / sampleRate).toBeGreaterThan(5.5);
  expect(samples.reduce((a, v) => Math.max(a, Math.abs(v)), 0)).toBeGreaterThan(0.02); // the fake microphone's song
  const [json] = await Promise.all([page.waitForEvent('download'), page.locator('#json').click()]);
  expect(JSON.parse(readFileSync((await json.path())!, 'utf8')).plan[0].midi).toBe(60);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

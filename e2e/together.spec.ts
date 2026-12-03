import type { Page } from '@playwright/test';
import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// Play together. The '@together' and '@team' tests have their own Playwright projects (their fake microphone plays the
// matching fixture, padded so a run at tempo 100 % lines up). The others run in the 'clean' project.
const KEY = 'flute-hero.v1';
const RUN_MS = (fixture.seconds * 3 + 30) * 1000;

async function twoPlayers(page: Page, mode: 'turns' | 'team' | 'duet'): Promise<void> {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await openSongOptions(page);
  await page.getByTestId(`together-${mode}`).click();
  await page.getByTestId('players-open').click();
  await page.getByTestId('player-add').click();
  await page.getByTestId('players-close').click();
  await page.locator('#tempo').fill('100');
  await page.getByTestId('options-close').click();
}

test('@together Take turns, 2 players: each gets stars and the waiting player sees a countdown', async ({ page }) => {
  await twoPlayers(page, 'turns');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('turn-countdown-1')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('player-stars-0')).toBeAttached({ timeout: RUN_MS });
  for (const i of [0, 1]) {
    expect(Number(await page.getByTestId(`player-stars-${i}`).textContent())).toBeGreaterThanOrEqual(2);
  }
});

test('@team Team, 2 players: one team score of at least 2 stars', async ({ page }) => {
  await twoPlayers(page, 'team');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('team-stars')).toBeAttached({ timeout: RUN_MS });
  expect(Number(await page.getByTestId('team-stars').textContent())).toBeGreaterThanOrEqual(2);
});

test('@duet Duet, 2 players: each plays their own part and gets at least 2 stars', async ({ page }) => {
  await twoPlayers(page, 'duet');
  await page.getByTestId('start').click();
  await expect(page.getByTestId('player-stars-0')).toBeAttached({ timeout: RUN_MS });
  for (const i of [0, 1]) {
    expect(Number(await page.getByTestId(`player-stars-${i}`).textContent())).toBeGreaterThanOrEqual(2);
  }
});

test('with duetParts off there is no Duet option', async ({ page }) => {
  await page.addInitScript((k) => {
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, settings: { ...(v.settings ?? {}), features: { ...(v.settings?.features ?? {}), duetParts: false } } }));
  }, KEY);
  await page.goto(`/#/play/${fixture.id}`);
  await openSongOptions(page);
  await expect(page.getByTestId('together-turns')).toBeVisible();
  await expect(page.getByTestId('together-duet')).toHaveCount(0);
});

test('with playTogether off there is no picker and no players sheet', async ({ page }) => {
  await page.addInitScript((k) => {
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...v, settings: { ...(v.settings ?? {}), features: { ...(v.settings?.features ?? {}), playTogether: false } } }));
  }, KEY);
  await page.goto(`/#/play/${fixture.id}`);
  await expect(page.getByTestId('start')).toBeVisible();
  await openSongOptions(page);
  await expect(page.getByTestId('together-turns')).toHaveCount(0);
  await expect(page.getByTestId('players-open')).toHaveCount(0);
});

test('a Take-turns run leaves the solo leaderboard untouched', async ({ page }) => {
  await twoPlayers(page, 'turns');
  const runs = (): Promise<unknown> => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}').runs ?? {}, KEY);
  const before = await runs();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('player-stars-0')).toBeAttached({ timeout: RUN_MS });
  expect(await runs()).toEqual(before);
  const together = await page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k) ?? '{}').togetherRuns ?? {}).length, KEY);
  expect(together).toBe(2);
});

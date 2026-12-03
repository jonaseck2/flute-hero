import { test, expect } from './base';
import { fixture } from './fixture';

// Runs in the 'silent' project: the fake microphone plays 10 s of silence.
test('practice: a silent microphone shows the waiting hint, then the microphone hint', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  const wait = page.getByTestId('practice-wait');
  await expect(wait).toBeVisible({ timeout: 3500 });
  await expect(wait).toContainText('Waiting for');
  await expect(wait).toContainText("Can't hear you", { timeout: 4000 });
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(wait).toBeHidden();
});

// Practice lights the grip of the note it waits on, from the start, on every level.
test('Practice on Hard: the first note\'s chart is lit at once', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-hard').click();
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('staff-toggle')).toBeVisible({ timeout: 10_000 });
  const chart = page.getByTestId('fingering');
  await expect(chart).toHaveClass(/\blit\b/, { timeout: 1000 });
  await expect.poll(async () => Number(await chart.evaluate((e) => getComputedStyle(e).opacity)), { timeout: 2000 }).toBeGreaterThan(0.8);
});

test('waitGrip off: Practice on Hard keeps the chart hidden', async ({ page }) => {
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, JSON.stringify({ settings: { features: { waitGrip: false } } }));
  });
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-hard').click();
  await page.getByTestId('mode-practice').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('staff-toggle')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(3500);
  await expect(page.getByTestId('fingering')).toHaveCount(0);
});


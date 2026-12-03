import { test, expect } from './base';
import { fixture } from './fixture';

// The next note's fingering is drawn large and dimmed on the right of the lanes (plan 2026-12-01).
async function startEasy(page: import('@playwright/test').Page): Promise<void> {
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await page.getByTestId('mode-playalong').click(); // Practice lights the chart (waitGrip); this checks the dimmed look.
  await page.getByTestId('start').click();
}

for (const width of [360, 800]) {
  test(`Easy at ${width} px: the chart spans the lanes on the right, dimmed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await startEasy(page);
    const chart = page.getByTestId('fingering');
    await expect(chart).toBeVisible({ timeout: 10_000 });
    const stage = page.locator('.stage');
    await expect(stage.getByTestId('fingering')).toHaveCount(1);
    // The chart follows the hit line, which is known after the first frames of the run.
    await expect.poll(async () => (await chart.locator('svg').boundingBox())!.height / (await stage.boundingBox())!.height, { timeout: 5000 })
      .toBeGreaterThanOrEqual(0.6);
    const s = (await stage.boundingBox())!;
    const c = (await chart.locator('svg').boundingBox())!;
    expect(s.x + s.width - (c.x + c.width)).toBeLessThanOrEqual(16);
    const opacity = Number(await chart.evaluate((e) => getComputedStyle(e).opacity));
    expect(opacity).toBeLessThanOrEqual(0.35);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test('legend feature off: no chart on Easy', async ({ page }) => {
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (localStorage.getItem(k)) return;
    localStorage.setItem(k, JSON.stringify({ settings: { features: { legend: false } } }));
  });
  await startEasy(page);
  await expect(page.getByTestId('staff-toggle')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(2000);
  await expect(page.getByTestId('fingering')).toHaveCount(0);
});

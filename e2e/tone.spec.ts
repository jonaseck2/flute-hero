import type { Page } from '@playwright/test';
import { test, expect } from './base';
import { fixture } from './fixture';

const cleanCount = async (page: Page): Promise<number> =>
  Number((await page.locator('canvas.lanes').getAttribute('data-clean-count')) ?? 0);

test('clean run: gold rings while playing, "100 % clean" on the end screen', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('start').click();
  // The rings are canvas pixels; the lanes canvas exposes how many it drew.
  await expect.poll(() => cleanCount(page), { timeout: 30_000 }).toBeGreaterThan(0);
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('tone-line')).toContainText('100');
});

test('feature-tone and feature-drills off: no rings, no tone line, no drill offer', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('flute-hero.v1')) {
      localStorage.setItem('flute-hero.v1', JSON.stringify({ settings: { features: { tone: false, drills: false } } }));
    }
  });
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('feature-tone')).not.toBeChecked();
  await expect(page.getByTestId('feature-drills')).not.toBeChecked();
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await page.getByTestId('start').click();
  await page.waitForTimeout(6000);
  expect(await cleanCount(page)).toBe(0);
  await expect(page.getByTestId('stars')).toBeVisible({ timeout: (fixture.seconds + 10) * 1000 });
  await expect(page.getByTestId('tone-line')).toHaveCount(0);
  await expect(page.getByTestId('tone-tip')).toHaveCount(0);
  await expect(page.getByTestId('drill-offer')).toHaveCount(0);
});

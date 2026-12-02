import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// Own Playwright project ('goal'): its fake microphone plays the test song after a silent lead-in that
// puts the first note where Play along expects it at tempo 100 % (4 beats of lead-in), so a run can earn stars.
const RUN_MS = (fixture.seconds + 12) * 1000;
const KEY = 'flute-hero.v1';

test('(c) pin the test song as a goal, play it at Easy: the ladder shows a dot', async ({ page }) => {
  await page.goto('/#/');
  await page.getByTestId(`goal-pin-${fixture.id}`).click();
  await expect(page.getByTestId(`goal-ladder-${fixture.id}`).locator('.dot.on')).toHaveCount(0);
  // Play along at Easy records a run. The fake microphone plays at 100 %, so match the tempo.
  await page.goto(`/#/play/${fixture.id}`);
  await page.getByTestId('level-easy').click();
  await page.getByTestId('mode-playalong').click();
  await openSongOptions(page);
  await page.locator('#tempo').fill('100');
  await page.getByTestId('options-close').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('stars')).toHaveText('3', { timeout: RUN_MS });
  await page.goto('/#/');
  const dots = await page.getByTestId(`goal-ladder-${fixture.id}`).locator('.dot.on').count();
  expect(dots).toBeGreaterThanOrEqual(1);
  expect((await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), KEY)).goalMilestones[fixture.id]).toContain('easy3');
});

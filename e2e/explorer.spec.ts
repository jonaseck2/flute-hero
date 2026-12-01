import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 360, height: 740 } });

test('Explorer: cards, "Not now" swaps one, placement skips through and offers the cards', async ({ page }) => {
  await page.goto('/#/explore');
  await expect(page.getByTestId('explore-place')).toBeVisible();
  const cards = page.locator('[data-testid^="card-"]:not([data-testid^="card-ignore"]):not([data-testid^="card-play"]):not([data-testid^="card-song"])');
  await expect(cards).toHaveCount(2); // a fresh player: N1 and R1 are the gaps with a drill
  await page.getByTestId('card-ignore-N1').click();
  await expect(page.getByTestId('card-N1')).toHaveCount(0);
  await expect(page.getByTestId('card-R1')).toBeVisible();
  // targets are at least 44 px
  for (const id of ['card-ignore-R1', 'explore-place', 'explore-ear']) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
  }
  await page.getByTestId('explore-place').click();
  for (let step = 1; step <= 4; step++) {
    await expect(page.getByTestId(`place-step-${step}`)).toBeVisible();
    await expect(page.getByTestId('place-counter')).toHaveText(`Step ${step} of 4`);
    await page.getByTestId('place-skip').click();
  }
  await expect(page.getByTestId('place-result-title')).toBeVisible();
  await expect(page.getByTestId('place-skills')).toContainText('Nothing was marked');
  await page.getByTestId('place-to-explore').click();
  await expect(page.getByTestId('explore-place')).toHaveCount(0); // the check has run
  // the card the player ignored stays ignored
  await expect(page.getByTestId('card-N1')).toHaveCount(0);
});

test('progression off: #/explore and #/placement fall back to the song list', async ({ page }) => {
  await page.addInitScript(() => {
    const k = 'flute-hero.v1';
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ settings: { features: { progression: false } } }));
  });
  for (const route of ['/#/explore', '/#/placement']) {
    await page.goto(route);
    await expect(page.getByTestId('explore-place')).toHaveCount(0);
    await expect(page.getByTestId('place-counter')).toHaveCount(0);
  }
});

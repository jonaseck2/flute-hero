import { test, expect } from './base';
import { fixture } from './fixture';

// The first visit installs the worker, which claims the page (controllerchange). Before 2026-12-02
// that reloaded the page and emptied a half-typed song (found as a goals.spec failure).
test('first install does not reload the page under the player', async ({ page }) => {
  let loads = 0;
  page.on('load', () => { loads++; });
  await page.goto('/#/entry');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  await page.waitForTimeout(1000);
  expect(loads).toBe(1);
  await page.getByTestId('entry-title').fill('Half typed');
  await expect(page.getByTestId('entry-title')).toHaveValue('Half typed');
});

test('manifest is served, parses, and every icon resolves', async ({ page, request }) => {
  await page.goto('/');
  const url = new URL('manifest.webmanifest', page.url()).href;
  const res = await request.get(url);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/manifest\+json|application\/json/);
  const m = await res.json();
  expect(m.name).toBe('Flute Hero');
  expect(m.icons.length).toBeGreaterThanOrEqual(3);
  for (const icon of m.icons as { src: string }[]) {
    const r = await request.get(new URL(icon.src, url).href);
    expect(r.status(), icon.src).toBe(200);
  }
});

test('the worker controls the page after a reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
});

test('offline: the reloaded page still lists songs and has the self-hosted font', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId(`song-${fixture.id}`)).toBeVisible();
  await page.evaluate(() => document.fonts.load('16px "Bricolage Grotesque"'));
  expect(await page.evaluate(() => document.fonts.check('16px "Bricolage Grotesque"'))).toBe(true);
});

test('feature-install off: no install button in Settings', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('flute-hero.v1')) {
      localStorage.setItem('flute-hero.v1', JSON.stringify({ settings: { features: { install: false } } }));
    }
  });
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('feature-install')).not.toBeChecked();
  await expect(page.getByTestId('install-app')).toHaveCount(0);
});

// Until 2026-12-25 the worker answered every page it had not cached with the game, so the microphone test in
// Settings and the recording pages opened the song list on any phone that had visited the app before.
test('with the worker in control, the separate pages open themselves; offline they fall back to the game', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  await page.getByTestId('settings').click();
  await page.getByTestId('mic-test-link').click();
  await expect(page).toHaveTitle('Flute Hero pitch test');
  await page.goto('/piano-test.html');
  await expect(page).toHaveTitle('Flute Hero: piano recording');
  await context.setOffline(true);
  await page.goto('/poly-test.html');
  await expect(page.getByTestId(`song-${fixture.id}`)).toBeVisible();
});

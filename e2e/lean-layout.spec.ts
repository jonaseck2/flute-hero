import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';

// Song screen on a phone: level, mode, Listen, Start and the lanes fit in the first screen. Rare controls sit in
// the options sheet behind the ⋯ button, and the recorder is an app setting only.
test('song screen at 390 x 844: Start and the lanes are in the first viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  const start = (await page.getByTestId('start').boundingBox())!;
  expect(start.y + start.height, `Start bottom ${start.y + start.height}`).toBeLessThanOrEqual(844);
  const lanes = (await page.locator('canvas.lanes').boundingBox())!;
  expect(lanes.y, `lanes top ${lanes.y}`).toBeLessThan(500);
  expect(lanes.height, `lanes height ${lanes.height}`).toBeGreaterThan(150);
  expect(lanes.y + 150, 'at least 150 px of lanes above the fold').toBeLessThanOrEqual(844);
});

test('song screen at 360 px has no sideways scroll, with a long title the options button stays on screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(wide).toBeLessThanOrEqual(360);
  await page.evaluate(() => { document.querySelector('.song-title')!.textContent = 'A very long song title that goes on and on and on and on'; });
  const opt = (await page.getByTestId('song-options').boundingBox())!;
  expect(opt.x + opt.width).toBeLessThanOrEqual(360);
});

test('rare controls are not on the song screen, they are in the options sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  for (const id of ['together-solo', 'mode-harmony', 'transpose-out', 'follow-tempo', 'concert-open', 'goal-chart']) {
    await expect(page.getByTestId(id)).toHaveCount(0);
  }
  await expect(page.locator('[data-testid^="song-instrument-"]')).toHaveCount(0);
  await openSongOptions(page);
  const sheet = page.getByTestId('song-options-sheet');
  for (const id of ['together-solo', 'mode-harmony', 'transpose-out', 'concert-open', 'song-phrases', 'song-share']) {
    await expect(sheet.getByTestId(id)).toHaveCount(1);
  }
  await page.getByTestId('options-close').click();
  await expect(sheet).toHaveCount(0);
  await openSongOptions(page);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
});

test('a recorder other than soprano shows as a chip, set in Settings only', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('recorder-chip')).toHaveCount(0);
  await page.goto('/#/');
  await page.getByTestId('settings').click();
  await page.getByTestId('instrument-alto').click();
  await page.getByTestId('settings-close').click();
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('recorder-chip')).toBeVisible();
  await expect(page.locator('[data-testid^="song-instrument-"]')).toHaveCount(0);
});

test('Take turns chosen in the sheet hides the mode row, Solo brings it back', async ({ page }) => {
  await page.goto(`/#/play/${fixture.id}?mode=practice`);
  await expect(page.getByTestId('mode-practice')).toBeVisible();
  await openSongOptions(page);
  await page.getByTestId('together-turns').click();
  await page.getByTestId('options-close').click();
  await expect(page.getByTestId('mode-practice')).toBeHidden();
  await openSongOptions(page);
  await page.getByTestId('together-solo').click();
  await page.getByTestId('options-close').click();
  await expect(page.getByTestId('mode-practice')).toBeVisible();
});

// Song list on a phone: one row per song, top bar on one line, Tuner and Mic check in Settings.
test('song list at 390 x 844: six rows visible, no share icon, no phrases link', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#/');
  await expect(page.getByTestId(`song-${fixture.id}`)).toBeVisible();
  await expect(page.locator('[data-testid^="phrases-"]')).toHaveCount(0);
  const rows = page.locator('li.song-row');
  let visible = 0;
  for (const r of await rows.all()) {
    const b = await r.boundingBox();
    if (b && b.y + b.height <= 844) visible++;
  }
  expect(visible, `rows fully visible: ${visible}`).toBeGreaterThanOrEqual(6);
  // Share moved to the song screen's top bar (parent, 2026-12-02): no share icon in the list.
  await expect(page.locator('[data-testid^="share-"]')).toHaveCount(0);
  const row = page.locator('li.song-row', { has: page.getByTestId(`song-${fixture.id}`) });
  const title = (await row.locator('.song').boundingBox())!;
  const rowBox = (await row.boundingBox())!;
  expect(rowBox.height, `row height ${rowBox.height}`).toBeLessThan(110);
  expect(title.width).toBeGreaterThan(150);
  // Settings sits on the title line at the right; New, Scan and Record share one row from the left (parent, 2026-12-02).
  const brand = (await page.locator('.brand').boundingBox())!;
  const gear = (await page.getByTestId('settings').boundingBox())!;
  expect(Math.abs(gear.y + gear.height / 2 - (brand.y + brand.height / 2)), 'settings on the title line').toBeLessThan(12);
  expect(gear.x + gear.width, 'settings at the right').toBeGreaterThan(390 - 40);
  const ys = await Promise.all(['new-song', 'home-scan', 'record'].map(async (id) => {
    const l = page.getByTestId(id);
    return (await l.count()) ? (await l.boundingBox())!.y : null;
  }));
  const present = ys.filter((y): y is number => y !== null);
  expect(Math.max(...present) - Math.min(...present), 'actions on one line').toBeLessThan(8);
  const first = (await page.getByTestId('new-song').boundingBox())!;
  expect(first.x, 'actions start at the left').toBeLessThan(brand.x + 4);
  // Three stars on every row, their right edges in one column (parent, 2026-12-02).
  const rights = await page.locator('.song-sub .stars').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
  expect(rights.length).toBeGreaterThan(6);
  expect(Math.max(...rights) - Math.min(...rights), 'stars aligned').toBeLessThanOrEqual(1);
});

test('Tuner and Mic check are rows in Settings, Quick drill is a song-shaped row', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.getByTestId('tuner-link')).toHaveCount(0);
  await expect(page.locator('.list-foot')).toHaveCount(0);
  await page.getByTestId('settings').click();
  const sheet = page.getByTestId('settings-sheet');
  await expect(sheet.getByTestId('tuner-link')).toHaveAttribute('href', /tuner/);
  await expect(sheet.getByTestId('mic-test-link')).toHaveAttribute('href', 'pitch-test.html');
  // Both read as buttons: a filled background, a 44 px touch height, side by side on one line.
  for (const id of ['tuner-link', 'mic-test-link']) {
    const look = await sheet.getByTestId(id).evaluate((e) => {
      const cs = getComputedStyle(e);
      return { bg: cs.backgroundColor, h: e.getBoundingClientRect().height };
    });
    expect(look.bg, `${id} background`).not.toBe('rgba(0, 0, 0, 0)');
    expect(look.h, `${id} height`).toBeGreaterThanOrEqual(44);
  }
  const tops = await sheet.locator('.sheet-actions > a').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops).size, 'one line').toBe(1);
});

test('song list at 360 px: the three stars line up in one column on every row', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto('/#/');
  await expect(page.locator('.song-sub .stars').first()).toBeVisible();
  const rights = await page.locator('.song-sub .stars').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().right)));
  expect(Math.max(...rights) - Math.min(...rights), `star right edges ${[...new Set(rights)].join(',')}`).toBeLessThanOrEqual(1);
});

test('song screen: share icon top right, left of the options button', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/#/play/${fixture.id}`);
  const share = (await page.getByTestId('song-share-top').boundingBox())!;
  const opts = (await page.getByTestId('song-options').boundingBox())!;
  expect(Math.abs(share.y + share.height / 2 - (opts.y + opts.height / 2)), 'same line').toBeLessThan(6);
  expect(share.x + share.width, 'left of the options button').toBeLessThanOrEqual(opts.x + 1);
  expect(opts.x + opts.width, 'at the right edge').toBeGreaterThan(390 - 32);
});

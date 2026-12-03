import { test, expect, openSongOptions } from './base';
import { fixture } from './fixture';
import { concertPlayback } from './concert-playback';

test('concert records, lists and plays back a recording', async ({ page }) => {
  await page.goto(`/#/concert/${fixture.id}`);
  await page.getByTestId('concert-start').click();
  await expect(page.getByTestId('concert-next-note')).toBeVisible();
  await page.waitForTimeout(4000);
  await page.getByTestId('concert-stop').click();
  // The end view offers the listen-back link.
  await expect(page.getByTestId('concert-stars')).toBeAttached({ timeout: 15_000 });
  const listen = page.getByTestId('concert-listen');
  try {
    await expect(listen).toBeVisible({ timeout: 10_000 });
  } catch (e) {
    const failed = page.getByTestId('concert-failed');
    const text = (await failed.count()) ? await failed.innerText() : '(no concert-failed element)';
    throw new Error(`concert-listen not visible after 10 s. concert-failed: ${text}\n${String(e)}`);
  }
  await listen.click();
  const playback = await concertPlayback(page);
  const duration = Number(await playback.getAttribute('data-duration'));
  // About 4 s of audio, plus the lead-in and the 0.9 s stop delay: the decoded length is finite and positive.
  expect(duration).toBeGreaterThan(2);
  expect(duration).toBeLessThan(30);

  // The recording is in the list of the song.
  await page.goto(`/#/concert/${fixture.id}`);
  await expect(page.getByTestId('concert-list').locator('[data-testid^="concert-play-"]')).toHaveCount(1);
  await expect(page.getByTestId('concert-list').locator('[data-testid^="concert-share-"]')).toHaveCount(1);
});

test('leaving the route mid-concert leaves no live mic track', async ({ page }) => {
  // Record every audio track the page opens so the test can read their state afterwards.
  await page.addInitScript(() => {
    const w = window as unknown as { __tracks: MediaStreamTrack[] };
    w.__tracks = [];
    const md = navigator.mediaDevices;
    const orig = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      const s = await orig(c);
      w.__tracks.push(...s.getAudioTracks());
      return s;
    };
  });
  await page.goto(`/#/concert/${fixture.id}`);
  await page.getByTestId('concert-start').click();
  await expect(page.getByTestId('concert-next-note')).toBeVisible();
  await page.goto('/#/');
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((t) => t.readyState)))
    .toEqual(expect.arrayContaining(['ended']));
  const states = await page.evaluate(() => (window as unknown as { __tracks: MediaStreamTrack[] }).__tracks.map((t) => t.readyState));
  expect(states.length).toBeGreaterThan(0);
  expect(states.every((s) => s === 'ended')).toBe(true);
});

test('the Concert link of an exercise and a card opens the concert screen, not "Song not found"', async ({ page }) => {
  for (const id of ['ex-1-1', 'card-N8']) {
    await page.goto(`/#/play/${id}`);
    await openSongOptions(page);
    await page.getByTestId('concert-open').click();
    await expect(page.getByTestId('concert-start')).toBeVisible();
    await expect(page.getByText('This song is not in this browser.')).toHaveCount(0);
  }
  await page.goto('/#/drill/ex-1-1');
  await expect(page.getByTestId('drill-none')).toBeVisible();
});

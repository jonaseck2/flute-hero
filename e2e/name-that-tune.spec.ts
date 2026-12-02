import { readFileSync } from 'node:fs';
import { test, expect } from './base';

test('Name that tune: 12 items, a result table, a valid JSON download; the worker does not precache the page', async ({ page, request }) => {
  await page.goto('/name-that-tune.html');
  await page.locator('#listener').fill('Test');
  await page.locator('#begin').click();
  for (let i = 1; i <= 12; i++) {
    await expect(page.locator('#progress')).toHaveText(`${i} of 12`);
    await page.locator('#play').click();
    const choices = page.locator('#choices button');
    await expect(choices).toHaveCount(5);
    await choices.nth(i === 12 ? 4 : 0).click(); // the last answer is "I don't know"
  }
  await expect(page.locator('#results tr[data-row]')).toHaveCount(12);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()]);
  const data = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  expect(data).toHaveLength(12);
  for (const a of data) {
    expect(Object.keys(a).sort()).toEqual(['answer', 'correct', 'listener', 'self', 'songId', 'version']);
    expect(a.listener).toBe('Test');
  }
  expect(data[11].answer).toBe('unknown');
  expect(data[11].correct).toBe(false);
  const sw = await (await request.get('/sw.js')).text();
  expect(sw).not.toContain('name-that-tune.html');
});

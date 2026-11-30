import { test, expect } from '@playwright/test';
import { encodeSong } from '../src/share/codec';
import { LIBRARY } from '../src/library/songs';

test('share: import a song link, reject a bad one', async ({ page }) => {
  const song = { ...LIBRARY[0]!, title: 'Shared test song', source: 'recorded' as const, id: 'x', libraryId: undefined };
  await page.goto(`/#song=${encodeSong(song)}`);
  await page.getByTestId('import-save').click();
  await page.goto('/#/');
  await expect(page.getByText('Shared test song')).toBeVisible();

  await page.goto('/#song=garbage');
  await expect(page.getByTestId('toast')).toContainText("That link didn't work");
});

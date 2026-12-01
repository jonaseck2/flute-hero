import { test, expect } from './base';
import { encodeSong } from '../src/share/codec';
import { LIBRARY } from '../src/library/songs';

// A saved song shows Edit, pin and share beside its title. On a 412 px phone they squeezed the
// title to two letters a line ("Sv / är / ds / da / ns", 2026-12-01). The title must stay one line.
for (const width of [360, 412, 480, 800]) {
  test(`My songs: a saved song's title stays on one line at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const song = { ...LIBRARY[0]!, title: 'Svärdsdans', source: 'entered' as const, id: 'x', libraryId: undefined };
    await page.goto(`/#song=${encodeSong(song)}`);
    await page.getByTestId('import-save').click();
    await page.goto('/#/');
    const name = page.locator('.song-name', { hasText: 'Svärdsdans' });
    await expect(name).toBeVisible();
    const box = (await name.boundingBox())!;
    expect(box.height, `title box ${box.width}x${box.height}`).toBeLessThan(40);
  });
}

import { readFileSync } from 'node:fs';

export const fixture: { id: string; title: string; seconds: number; notes: number; firstNote: string } = JSON.parse(
  readFileSync('test-results/fixtures/song.json', 'utf8'),
);

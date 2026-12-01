import type { Performance } from './store';

/**
 * Ids to delete, oldest first. Keeps the `perSong` newest recordings of each song, then drops the oldest
 * remaining ones while the total exceeds `totalBytes`. The newest recording overall always stays.
 */
export function prune(all: Performance[], perSong = 5, totalBytes = 100 * 2 ** 20): string[] {
  const byAge = [...all].sort((a, b) => a.createdAt - b.createdAt);
  const drop = new Set<string>();
  const seen = new Map<string, number>();
  // Newest first: the first `perSong` of a song stay.
  for (const p of [...byAge].reverse()) {
    const n = (seen.get(p.songId) ?? 0) + 1;
    seen.set(p.songId, n);
    if (n > perSong) drop.add(p.id);
  }
  let total = byAge.filter((p) => !drop.has(p.id)).reduce((s, p) => s + p.bytes, 0);
  const newest = byAge[byAge.length - 1];
  for (const p of byAge) {
    if (total <= totalBytes) break;
    if (drop.has(p.id) || p === newest) continue;
    drop.add(p.id);
    total -= p.bytes;
  }
  return byAge.filter((p) => drop.has(p.id)).map((p) => p.id);
}

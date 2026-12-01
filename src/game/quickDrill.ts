import type { Store } from '../storage/store';
import { isOn } from '../features';
import { pickWeaknessAcross } from './weakness';

/**
 * The song whose weakness the "Quick drill" link opens, or null (drills off, or no song has a weakness).
 * Each song is judged with the options the drill screen uses for it, so the drill that opens drills this
 * same weakness. On equal evidence a goal song wins (only when `goals` is on).
 */
export function quickDrillSong(store: Store): string | null {
  if (!isOn(store, 'drills')) return null;
  const songs = store.listSongs().filter((s) => s.notes.length > 0);
  const byId = new Map(songs.map((s) => [s.id, s]));
  const bySong = Object.fromEntries(songs.map((s) => [s.id, store.getRunStats(s.id)]));
  const march = isOn(store, 'marchDrills');
  const hit = pickWeaknessAcross(bySong, {
    preferSongIds: isOn(store, 'goals') ? store.getGoals() : [],
    perSong: (id) => ({ march: march && !!byId.get(id)?.tags?.includes('march'), bpm: byId.get(id)?.bpm }),
  });
  return hit?.songId ?? null;
}

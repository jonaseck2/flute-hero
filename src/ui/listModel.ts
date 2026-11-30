import type { Level } from '../game/levels';
import { LEVEL_ORDER } from '../game/levels';
import type { Store } from '../storage/store';

/** The level with the highest mastery for a song, or null when none has any. */
export function bestMastery(store: Pick<Store, 'getMastery'>, songId: string): { level: Level; value: number } | null {
  let best: { level: Level; value: number } | null = null;
  for (const level of LEVEL_ORDER) {
    const value = store.getMastery(songId, level);
    if (value > 0 && (!best || value > best.value)) best = { level, value };
  }
  return best;
}

/** Text for the week ring, or null when no day is done yet (a missed week shows nothing). */
export function weekRingView(daysDone: number, complete: boolean, goalDays: number): { done: number; total: number; complete: boolean } | null {
  if (daysDone <= 0) return null;
  return { done: Math.min(daysDone, goalDays), total: goalDays, complete };
}

import { LEVELS, LEVEL_ORDER, type Level } from '../game/levels';
import { counts, type Goal } from '../game/progress';
import type { Store } from '../storage/store';
import { isOn, currentInstrument } from '../features';
import { totalShift } from '../song/transpose';
import { pickWeakness } from '../game/weakness';
import { songById } from '../progress/songById';
import { makeDrill, type Drill } from '../game/drills';

export type EndView = {
  slow: boolean;
  newRank: number | null;
  record: boolean;
  masteryGain: number | null;
  offer: Level | null;
};

/** What the play-along end screen shows. Never a difference to the best, a lost rank or a drop. */
export function endView(i: {
  level: Level; tempo: number; stars: 1 | 2 | 3; rank: number | null; masteryRose: number;
  offerShown(l: Level): boolean;
}): EndView {
  const slow = !counts(LEVELS[i.level].tempo, i.tempo);
  const next = LEVEL_ORDER[LEVEL_ORDER.indexOf(i.level) + 1];
  const gain = Math.round(i.masteryRose * 100);
  return {
    slow,
    newRank: slow ? null : i.rank,
    record: !slow && i.rank === 1,
    masteryGain: gain > 0 ? gain : null,
    offer: !slow && i.stars === 3 && next && !i.offerShown(next) ? next : null,
  };
}

/** A theme draw happens only on a day that reached the goal's minutes. */
export function themeDrawDue(secondsByDate: Record<string, number>, goal: Goal, today: string): boolean {
  return (secondsByDate[today] ?? 0) >= goal.minutes * 60;
}

/**
 * The drill the end screen offers for a song id. Uses the STORED song: run stats are in stored
 * pitch, so the played (transposed and fitted) copy would apply the shift twice.
 */
export function endDrill(store: Store, songId: string): Drill | null {
  const song = songById(store, songId);
  if (!song || !isOn(store, 'drills') || song.notes.length === 0) return null;
  const w = pickWeakness(store.getRunStats(song.id), { march: isOn(store, 'marchDrills') && !!song.tags?.includes('march'), bpm: song.bpm });
  return w ? makeDrill(w, song, totalShift(store, song, currentInstrument(store))) : null;
}

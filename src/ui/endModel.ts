import { LEVELS, LEVEL_ORDER, type Level } from '../game/levels';
import { counts, type Goal } from '../game/progress';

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

import type { Store } from '../storage/store';
import { splitPhrases } from './phrases';
import { LEVELS, type Level } from './levels';

/** The ladder of one goal song, in the order it is climbed. */
export const MILESTONES = ['phrase1', 'allPhrases', 'easy3', 'medium3', 'hard3'] as const;
export type Milestone = (typeof MILESTONES)[number];

const STAR_MILESTONE: Record<Level, Milestone> = { easy: 'easy3', medium: 'medium3', hard: 'hard3' };

/**
 * Which steps of the ladder a song has reached. A level step needs a stored run of 3 stars at that level
 * (a run below the level's tempo never counts, so Hard needs tempo 1). Phrase steps read the learned flags,
 * which never clear, and a 3-star run stays among the top runs, so a reached step stays reached.
 */
export function milestones(store: Store, songId: string): Record<Milestone, boolean> {
  const out: Record<Milestone, boolean> = { phrase1: false, allPhrases: false, easy3: false, medium3: false, hard3: false };
  const learned = store.getPhraseProgress(songId);
  const song = store.listSongs().find((s) => s.id === songId);
  const n = song ? splitPhrases(song).length : 0;
  out.phrase1 = learned[0] === true;
  out.allPhrases = n > 0 && Array.from({ length: n }, (_, i) => learned[i] === true).every(Boolean);
  for (const level of Object.keys(STAR_MILESTONE) as Level[]) {
    out[STAR_MILESTONE[level]] = store.getRuns(songId, level).some((r) => r.stars === 3 && r.tempo >= LEVELS[level].tempo - 1e-9);
  }
  return out;
}

/** Number of steps reached, counted along the ladder (0 to 5). */
export const stepsReached = (m: Record<Milestone, boolean>): number => MILESTONES.filter((k) => m[k]).length;

/** The first open step of the first goal song that has one, or null (no goals, or all done). */
export function nextGoalStep(store: Store): { songId: string; milestone: Milestone } | null {
  for (const songId of store.getGoals()) {
    const m = milestones(store, songId);
    const milestone = MILESTONES.find((k) => !m[k]);
    if (milestone) return { songId, milestone };
  }
  return null;
}

import type { Song } from '../song/types';
import type { Store } from '../storage/store';
import type { NoteStat } from '../game/weakness';
import { skillRunInput, type RunMeta } from '../progress/evidence';
import { newStamps } from '../progress/stations';

/**
 * Stores the evidence of one finished song run and returns the station stamps the end screen shows.
 * `song` is the song as played (key shift, fit and an Easy fold), so `stats` align with its notes.
 * Per-note stats are keyed by the stored song's note index: a run with `folded` notes writes none.
 * Skill evidence is written for every run. Stamps are stored in every persona, shown only on the Path.
 */
export function saveRunEvidence(store: Store, run: { song: Song; folded: boolean; stats: NoteStat[]; shift: number; meta: RunMeta }): number[] {
  const before = store.getProgression();
  if (!run.folded) store.addRunStats(run.song.id, run.stats);
  const r = skillRunInput(run.song, run.stats, run.shift, run.meta);
  store.recordSkillRun(r.song, r.stats, r.meta);
  const stamps = newStamps(before, store.getProgression());
  return store.getSettings().persona === 'path' ? stamps : [];
}

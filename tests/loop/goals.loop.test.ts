import { describe, expect, it } from 'vitest';
import type { TrackEvent } from '../../src/audio/tracker';
import { PlayAlong } from '../../src/game/playalong';
import { Practice } from '../../src/game/practice';
import { recordPhrasePass, splitPhrases } from '../../src/game/phrases';
import { LEVELS, LEVEL_ORDER } from '../../src/game/levels';
import { milestones, nextGoalStep, stepsReached } from '../../src/game/goals';
import { LIBRARY } from '../../src/library/songs';
import { createStore } from '../../src/storage/store';
import { chartModel } from '../../src/ui/goalChart';
import { loopSong } from '../../src/ui/playModel';
import { LEAD_S, renderPerformance } from '../helpers/virtualPlayer';
import { runOffline, trackOffline } from '../helpers/offline';
import type { Song } from '../../src/song/types';

const song = LIBRARY[0]!;
const events = (s: Song, tempo = 1): TrackEvent[] => trackOffline(runOffline(renderPerformance(s, { tempo }), 48000));

// Closed loop: the ladder of one goal song climbs from 0 to 5 steps, in order, driven only by synthesised
// performances run through the app's detector, Practice and PlayAlong. Measured below: every step is reached
// by the one run that should reach it, and no run reaches another step early.
describe('goal ladder: closed loop', () => {
  it('reaches 1, 2, 3, 4, 5 steps in order and the chart shows the weeks', () => {
    const store = createStore(null);
    store.setGoals([song.id]);
    expect(stepsReached(milestones(store, song.id))).toBe(0);
    expect(nextGoalStep(store)).toEqual({ songId: song.id, milestone: 'phrase1' });

    const phrases = splitPhrases(song);
    const pass = (i: number): boolean => {
      const ph = phrases[i]!;
      const loop = loopSong(song, ph)!;
      const p = new Practice(loop);
      for (const e of events(loop)) p.onEvent(e);
      expect(p.done, `phrase ${i} done`).toBe(true);
      const r = p.result();
      return recordPhrasePass(store, song, ph, r.firstTry === r.total);
    };

    // Phrase 1 twice.
    expect(pass(0)).toBe(false);
    expect(stepsReached(milestones(store, song.id))).toBe(0);
    expect(pass(0)).toBe(true);
    expect(stepsReached(milestones(store, song.id))).toBe(1);
    expect(nextGoalStep(store)).toEqual({ songId: song.id, milestone: 'allPhrases' });

    // The remaining phrases, twice each.
    for (let i = 1; i < phrases.length; i++) {
      pass(i);
      pass(i);
    }
    expect(milestones(store, song.id)).toMatchObject({ phrase1: true, allPhrases: true, easy3: false });
    expect(stepsReached(milestones(store, song.id))).toBe(2);

    // Play along at each level's tempo.
    const dates = ['2026-11-18', '2026-11-25', '2026-12-02'];
    const reached: number[] = [];
    LEVEL_ORDER.forEach((level, k) => {
      const spec = LEVELS[level];
      const along = new PlayAlong(song, spec.tempo, { perfectMs: spec.perfectMs, latencyMs: 0 });
      for (const e of events(song, spec.tempo)) along.onEvent(e, e.t - LEAD_S);
      const sum = along.summary();
      expect(sum.stars, `${level} stars`).toBe(3);
      store.recordRun(song.id, level, { score: sum.score, stars: sum.stars, date: dates[k]!, perfect: 1, great: 0, good: 0, tempo: spec.tempo }, sum.mastery, spec.tempo);
      reached.push(stepsReached(milestones(store, song.id)));
    });
    expect(reached).toEqual([3, 4, 5]);
    expect(nextGoalStep(store)).toBeNull();

    const bars = chartModel(store.getWeekly(song.id), '2026-12-02');
    expect(bars.filter((b) => b.mastery !== null).map((b) => b.level)).toEqual(['easy', 'medium', 'hard']);
    expect(bars.filter((b) => b.mastery !== null).every((b) => b.mastery! > 0.5)).toBe(true);
  }, 120_000);
});

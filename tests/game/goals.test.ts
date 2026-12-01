import { describe, expect, it } from 'vitest';
import { createStore } from '../../src/storage/store';
import { LIBRARY } from '../../src/library/songs';
import { milestones, nextGoalStep, MILESTONES } from '../../src/game/goals';
import { chartModel } from '../../src/ui/goalChart';
import { pickWeakness, pickWeaknessAcross, type NoteStat } from '../../src/game/weakness';
import { splitPhrases } from '../../src/game/phrases';
import type { Run } from '../../src/game/progress';

const [A, B, C, D] = LIBRARY.map((s) => s.id) as [string, string, string, string];
const run = (stars: 1 | 2 | 3, date = '2026-12-01', tempo = 1): Run => ({ score: stars * 1000, stars, date, perfect: 1, great: 0, good: 0, tempo });
const mem = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 };
};

describe('goal songs', () => {
  it('keeps at most 3, no duplicates, no unknown ids', () => {
    const s = createStore(null);
    s.setGoals([A, B, C, D]);
    expect(s.getGoals()).toEqual([A, B, C]);
    s.setGoals([A, A, 'nope', B]);
    expect(s.getGoals()).toEqual([A, B]);
  });
  it('drops unknown ids on load and survives an old blob', () => {
    const st = mem();
    st.setItem('flute-hero.v1', JSON.stringify({ goals: [A, 'gone', 5, B] }));
    expect(createStore(st).getGoals()).toEqual([A, B]);
    st.setItem('flute-hero.v1', JSON.stringify({ progress: {}, runs: {} }));
    const s = createStore(st);
    expect(s.getGoals()).toEqual([]);
    expect(s.getWeekly(A)).toEqual([]);
  });
  it('persists goals', () => {
    const st = mem();
    createStore(st).setGoals([B]);
    expect(createStore(st).getGoals()).toEqual([B]);
  });
});

describe('weekly record', () => {
  it('keeps the max per week and one entry per week', () => {
    const s = createStore(null);
    s.recordWeekly(A, '2026-11-23', 'easy', 0.5);
    s.recordWeekly(A, '2026-11-23', 'medium', 0.4);
    s.recordWeekly(A, '2026-11-23', 'medium', 0.7);
    s.recordWeekly(A, '2026-11-30', 'easy', 0.3);
    s.recordWeekly(A, '2026-11-30', 'hard', 0.1);
    expect(s.getWeekly(A)).toEqual([
      { week: '2026-11-23', level: 'medium', mastery: 0.7 },
      { week: '2026-11-30', level: 'easy', mastery: 0.3 },
    ]);
  });
  it('recordRun records the week of the run date', () => {
    const s = createStore(null);
    s.recordRun(A, 'easy', run(2, '2026-12-02', 0.7), 0.6, 0.7);
    expect(s.getWeekly(A)).toEqual([{ week: '2026-11-30', level: 'easy', mastery: 0.6 }]);
  });
  it('a run below the level tempo is not recorded', () => {
    const s = createStore(null);
    s.recordRun(A, 'hard', run(3, '2026-12-02', 0.8), 0.9, 1);
    expect(s.getWeekly(A)).toEqual([]);
  });
});

describe('milestones', () => {
  it('ladder order', () => {
    expect(MILESTONES).toEqual(['phrase1', 'allPhrases', 'easy3', 'medium3', 'hard3']);
  });
  it('a 2-star run after a 3-star run keeps easy3', () => {
    const s = createStore(null);
    s.recordRun(A, 'easy', run(3), 0.9, 0.7);
    s.recordRun(A, 'easy', { ...run(2), score: 1 }, 0.5, 0.7);
    expect(milestones(s, A).easy3).toBe(true);
  });
  it('hard 3 needs full tempo; medium and hard are separate', () => {
    const s = createStore(null);
    s.recordRun(A, 'medium', run(3, '2026-12-01', 0.85), 0.9, 0.85);
    const m = milestones(s, A);
    expect([m.easy3, m.medium3, m.hard3]).toEqual([false, true, false]);
  });
  it('a stored hard 3-star run below tempo 1 does not count', () => {
    const st = mem();
    st.setItem('flute-hero.v1', JSON.stringify({ runs: { [`${A}:hard`]: [run(3, '2026-12-01', 0.8)] } }));
    expect(milestones(createStore(st), A).hard3).toBe(false);
    st.setItem('flute-hero.v1', JSON.stringify({ runs: { [`${A}:hard`]: [run(3, '2026-12-01', 1)] } }));
    expect(milestones(createStore(st), A).hard3).toBe(true);
  });
  it('phrase milestones read phrase progress', () => {
    const s = createStore(null);
    const n = splitPhrases(LIBRARY.find((x) => x.id === A)!).length;
    expect(n).toBeGreaterThan(1);
    s.markPhraseLearned(A, 0);
    expect(milestones(s, A)).toMatchObject({ phrase1: true, allPhrases: false });
    for (let i = 1; i < n; i++) s.markPhraseLearned(A, i);
    expect(milestones(s, A)).toMatchObject({ phrase1: true, allPhrases: true });
  });
  it('nextGoalStep: first goal with an open step, null without goals', () => {
    const s = createStore(null);
    expect(nextGoalStep(s)).toBeNull();
    s.setGoals([A, B]);
    expect(nextGoalStep(s)).toEqual({ songId: A, milestone: 'phrase1' });
    s.markPhraseLearned(A, 0);
    expect(nextGoalStep(s)).toEqual({ songId: A, milestone: 'allPhrases' });
  });
});

describe('chart model', () => {
  it('8 weeks ending at this week, gaps for empty weeks', () => {
    const bars = chartModel([{ week: '2026-11-30', level: 'easy', mastery: 0.4 }, { week: '2026-11-09', level: 'hard', mastery: 0.8 }], '2026-12-02');
    expect(bars).toHaveLength(8);
    expect(bars[7]).toEqual({ week: '2026-11-30', level: 'easy', mastery: 0.4 });
    expect(bars[0]!.week).toBe('2026-10-12');
    expect(bars[0]!.mastery).toBeNull();
    expect(bars[4]).toEqual({ week: '2026-11-09', level: 'hard', mastery: 0.8 });
  });
});

describe('weakness goal tie-break', () => {
  const miss = (midi: number, prev: number): NoteStat => ({ midi, prevMidi: prev, grade: null, cents: 0, wobble: 0, clean: false, dtMs: null, beats: 1, firstTry: true });
  const runs = (midi: number): NoteStat[][] => [[miss(midi, midi + 2), miss(midi, midi + 2), miss(midi, midi + 2)]];
  it('equal evidence: the goal song wins, either order', () => {
    const by = { [A]: runs(60), [B]: runs(62) };
    expect(pickWeaknessAcross(by, { preferSongIds: [B] })?.songId).toBe(B);
    expect(pickWeaknessAcross(by, { preferSongIds: [A] })?.songId).toBe(A);
    expect(pickWeaknessAcross(by)?.songId).toBe(A);
  });
  it('more evidence still wins over the goal', () => {
    const more = [[...runs(62)[0]!, miss(62, 64)]];
    expect(pickWeaknessAcross({ [A]: more, [B]: runs(60) }, { preferSongIds: [B] })?.songId).toBe(A);
  });
  it('pickWeakness still takes its old opts', () => {
    expect(pickWeakness(runs(60), { march: false, bpm: 100 })).not.toBeNull();
  });
});

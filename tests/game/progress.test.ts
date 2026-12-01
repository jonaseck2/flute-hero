import { describe, it, expect } from 'vitest';
import {
  insertRun, counts, nextMastery, weekProgress, weekStart, drawTheme, nextLatency, latencyAfterRun, DEFAULT_GOAL, THEMES, type Run,
} from '../../src/game/progress';

const run = (score: number): Run => ({ score, stars: 2, date: '2026-11-30', perfect: 1, great: 1, good: 1, tempo: 1 });

describe('insertRun', () => {
  it('keeps 5 sorted, rank 1 for a new best, null below 5th', () => {
    let top: Run[] = [];
    for (const s of [500, 400, 300, 200, 100]) top = insertRun(top, run(s)).top;
    const best = insertRun(top, run(600));
    expect(best.rank).toBe(1);
    expect(best.top.map((r) => r.score)).toEqual([600, 500, 400, 300, 200]);
    const low = insertRun(top, run(50));
    expect(low.rank).toBeNull();
    expect(low.top.map((r) => r.score)).toEqual([500, 400, 300, 200, 100]);
    expect(insertRun(top, run(250)).rank).toBe(4);
  });
  it('a tie ranks below the older run', () => {
    expect(insertRun([run(100)], run(100)).rank).toBe(2);
  });
});

describe('tempo and mastery', () => {
  it('counts only at or above the level tempo', () => {
    expect(counts(1, 0.5)).toBe(false);
    expect(counts(0.7, 0.7)).toBe(true);
    expect(counts(0.85, 1)).toBe(true);
  });
  it('mastery never decreases', () => {
    expect(nextMastery(0.8, 0.5)).toBe(0.8);
    expect(nextMastery(0.5, 0.8)).toBe(0.8);
  });
});

describe('week', () => {
  it('starts on Monday', () => {
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
    expect(weekStart('2026-12-07')).toBe('2026-12-07');
  });
  it('completes with 10 min Mon-Fri, ignores 9 min days and last week', () => {
    const full: Record<string, number> = {};
    for (const d of ['30', '01', '02', '03', '04']) full[d === '30' ? '2026-11-30' : `2026-12-${d}`] = 600;
    expect(weekProgress(full, DEFAULT_GOAL, '2026-12-04')).toEqual({ daysDone: 5, complete: true });
    expect(weekProgress({ ...full, '2026-12-04': 540 }, DEFAULT_GOAL, '2026-12-06')).toEqual({ daysDone: 4, complete: false });
    expect(weekProgress(full, DEFAULT_GOAL, '2026-12-07')).toEqual({ daysDone: 0, complete: false });
  });
});

describe('drawTheme', () => {
  const unlocked = ['default'];
  it('1 in 4, never twice a week, none when all unlocked', () => {
    expect(THEMES).toContain(drawTheme(unlocked, THEMES, () => 0.1, false));
    expect(drawTheme(unlocked, THEMES, () => 0.5, false)).toBeNull();
    expect(drawTheme(unlocked, THEMES, () => 0.1, true)).toBeNull();
    expect(drawTheme(THEMES, THEMES, () => 0.1, false)).toBeNull();
    expect(drawTheme(unlocked, THEMES, () => 0.1, false)).not.toBe('default');
  });
});

describe('nextLatency', () => {
  it('moves halfway to the median and converges', () => {
    const a = nextLatency(0, [80, 80, 80]);
    expect(a).toBe(40);
    expect(nextLatency(a, [80, 80, 80])).toBe(60);
    expect(nextLatency(0, [400, 400])).toBe(150);
    expect(nextLatency(0, [-400])).toBe(-150);
    expect(nextLatency(30, [])).toBe(30);
  });
});

describe('latencyAfterRun', () => {
  it('leaves latencyMs unchanged when the run had a drum mask', () => {
    expect(latencyAfterRun(20, [80, 80, 80], true)).toBe(20);
  });
  it('updates it when the run had no mask', () => {
    expect(latencyAfterRun(20, [80, 80, 80], false)).toBe(nextLatency(20, [80, 80, 80]));
  });
});

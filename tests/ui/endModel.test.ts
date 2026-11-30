import { describe, it, expect } from 'vitest';
import { endView, themeDrawDue } from '../../src/ui/endModel';

const base = { level: 'easy' as const, tempo: 0.7, stars: 3 as const, rank: 1 as number | null, masteryRose: 0, offerShown: () => false };

describe('endView', () => {
  it('offers the next level after 3 stars, once', () => {
    expect(endView(base).offer).toBe('medium');
    expect(endView({ ...base, level: 'medium', tempo: 0.85 }).offer).toBe('hard');
    expect(endView({ ...base, offerShown: () => true }).offer).toBeNull();
    expect(endView({ ...base, stars: 2 }).offer).toBeNull();
    expect(endView({ ...base, level: 'hard', tempo: 1 }).offer).toBeNull();
  });
  it('marks a slower run as practice tempo with no highlight or offer', () => {
    const v = endView({ ...base, tempo: 0.6, rank: null });
    expect(v.slow).toBe(true);
    expect(v.offer).toBeNull();
    expect(v.newRank).toBeNull();
    expect(endView(base).slow).toBe(false);
  });
  it('shows a new record only at rank 1 and the mastery delta only when it rose', () => {
    expect(endView(base).record).toBe(true);
    expect(endView({ ...base, rank: 3 }).record).toBe(false);
    expect(endView({ ...base, rank: 3 }).newRank).toBe(3);
    expect(endView(base).masteryGain).toBeNull();
    expect(endView({ ...base, masteryRose: 0.044 }).masteryGain).toBe(4);
    expect(endView({ ...base, masteryRose: 0.004 }).masteryGain).toBeNull();
  });
});

describe('themeDrawDue', () => {
  const goal = { minutes: 10 as const, days: 5 };
  it('is due once today reached the goal minutes', () => {
    expect(themeDrawDue({ '2026-11-30': 600 }, goal, '2026-11-30')).toBe(true);
    expect(themeDrawDue({ '2026-11-30': 599 }, goal, '2026-11-30')).toBe(false);
    expect(themeDrawDue({ '2026-11-29': 900 }, goal, '2026-11-30')).toBe(false);
  });
});

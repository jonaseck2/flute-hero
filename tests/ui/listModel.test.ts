import { describe, it, expect } from 'vitest';
import { bestMastery, weekRingView } from '../../src/ui/listModel';

const store = (m: Record<string, number>) => ({ getMastery: (id: string, l: string) => m[`${id}:${l}`] ?? 0 });

describe('bestMastery', () => {
  it('is null with no mastery', () => expect(bestMastery(store({}), 'a')).toBeNull());
  it('picks the highest level value', () =>
    expect(bestMastery(store({ 'a:easy': 0.9, 'a:medium': 0.4 }), 'a')).toEqual({ level: 'easy', value: 0.9 }));
  it('a harder level wins when its value is highest', () =>
    expect(bestMastery(store({ 'a:medium': 0.5, 'a:hard': 0.7 }), 'a')).toEqual({ level: 'hard', value: 0.7 }));
});

describe('weekRingView', () => {
  it('shows nothing at 0 days', () => expect(weekRingView(0, false, 5)).toBeNull());
  it('shows progress', () => expect(weekRingView(2, false, 5)).toEqual({ done: 2, total: 5, complete: false }));
  it('caps done at the goal', () => expect(weekRingView(6, true, 5)).toEqual({ done: 5, total: 5, complete: true }));
});

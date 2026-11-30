import { describe, it, expect } from 'vitest';
import { LEVELS, LEVEL_ORDER } from '../../src/game/levels';

describe('levels', () => {
  it('constants', () => {
    expect(LEVELS.hard).toEqual({ tempo: 1, perfectMs: 60, legend: false, staff: 'lead' });
    expect(LEVELS.easy).toEqual({ tempo: 0.7, perfectMs: 150, legend: true, staff: 'dim' });
    expect(LEVELS.medium).toEqual({ tempo: 0.85, perfectMs: 100, legend: false, staff: 'equal' });
    expect(LEVEL_ORDER).toEqual(['easy', 'medium', 'hard']);
  });
});

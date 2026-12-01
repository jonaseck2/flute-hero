import { describe, it, expect } from 'vitest';
import { columnLayout, maxPlayers } from '../../src/ui/togetherLayout';
import { compactLabels } from '../../src/ui/lanes';

describe('columnLayout', () => {
  it('3 players at 360 px are columns of 109.3 px', () => {
    const l = columnLayout(3, 360);
    expect(l.kind).toBe('columns');
    if (l.kind === 'columns') expect(l.width).toBeCloseTo(109.33, 1);
  });
  it('4 players at 360 px are badges, at 800 px columns', () => {
    expect(columnLayout(4, 360)).toEqual({ kind: 'badges' });
    expect(columnLayout(4, 800).kind).toBe('columns');
  });
  it('1 to 3 players at 360 px are columns, 4 to 6 badges', () => {
    for (const n of [1, 2, 3]) expect(columnLayout(n, 360).kind).toBe('columns');
    for (const n of [4, 5, 6]) expect(columnLayout(n, 360).kind).toBe('badges');
  });
});

describe('maxPlayers', () => {
  it('limits per mode', () => {
    expect(maxPlayers('turns', 3)).toBe(6);
    expect(maxPlayers('duet', 3)).toBe(3);
    expect(maxPlayers('team', 3)).toBe(Infinity);
    expect(maxPlayers('solo', 3)).toBe(1);
  });
});

describe('compactLabels', () => {
  it('drops octave primes and keeps the accidental', () => {
    expect(compactLabels(['C', 'C♯', 'C′'])).toEqual(['C', 'C♯', 'C']);
  });
  it('drops the prime on an accidental too', () => {
    expect(compactLabels(['B♭′′'])).toEqual(['B♭']);
  });
});

import { describe, expect, it } from 'vitest';
import { hintName, laneLabels } from '../../src/song/noteNames';

describe('laneLabels', () => {
  it('uses sharps and primes the higher duplicate letter', () => {
    expect(laneLabels([62, 66, 67, 69, 71, 74], 1)).toEqual(['D', 'F♯', 'G', 'A', 'B', 'D′']);
  });
  it('uses flats when keySig < 0', () => {
    expect(laneLabels([65, 70, 72], -1)).toEqual(['F', 'B♭', 'C']);
  });
});

describe('hintName', () => {
  it('gives English names with symbols', () => {
    expect(hintName(66, 1)).toBe('F♯');
    expect(hintName(68, 0)).toBe('G♯');
    expect(hintName(71, 0)).toBe('B');
    expect(hintName(70, -1)).toBe('B♭');
    expect(hintName(61, -2)).toBe('D♭');
  });
});

import { describe, expect, it } from 'vitest';
import { scoreScan } from '../helpers/scanScore';

const tune = Array.from({ length: 30 }, (_, k) => ({ midi: 60 + ((k * 5) % 14), beats: k % 3 ? 1 : 0.5 }));

describe('the scanner e2e score (the guard behind its 90 % bar)', () => {
  it('3 of 30 pitches changed score 90 %', () => {
    const read = tune.map((n, k) => (k % 10 === 4 ? { ...n, midi: n.midi + 1 } : n));
    expect(scoreScan(read, tune).pitch).toBeCloseTo(0.9, 9);
  });
  it('one extra note costs nothing on pitch; one missing note costs one note', () => {
    expect(scoreScan([...tune.slice(0, 10), { midi: 90, beats: 1 }, ...tune.slice(10)], tune).pitch).toBe(1);
    expect(scoreScan([...tune.slice(0, 10), ...tune.slice(11)], tune).matched).toBe(29);
  });
  it('lengths are scored over the matched notes', () => {
    const read = tune.map((n, k) => (k < 6 ? { ...n, beats: 2 } : n));
    expect(scoreScan(read, tune).length).toBeCloseTo(24 / 30, 9);
  });
});

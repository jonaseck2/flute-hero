import { describe, expect, it } from 'vitest';
import type { Frame } from '../../src/audio/tracker';
import { segment } from '../../src/record/segment';

const HOP = 0.01;

/** Notes of 300 ms each, 20 ms silence between them. */
function frames(midis: number[]): Frame[] {
  const out: Frame[] = [];
  let t = 0;
  const push = (midi: number | null, ms: number) => {
    for (let i = 0; i < ms / 10; i++) {
      out.push({ t: Math.round(t * 1000) / 1000, db: midi === null ? -90 : -20, midi, cents: 0 });
      t += HOP;
    }
  };
  for (const m of midis) {
    push(m, 300);
    push(null, 20);
  }
  return out;
}

describe('segment', () => {
  it('turns G-A-B into three notes of about 0.3 s', () => {
    const raws = segment(frames([67, 69, 71]));
    expect(raws.map((r) => r.midi)).toEqual([67, 69, 71]);
    for (const r of raws) expect(Math.abs(r.dur - 0.3)).toBeLessThanOrEqual(0.03);
    expect(raws[1]!.t - raws[0]!.t).toBeCloseTo(0.32, 1);
  });

  it('drops notes shorter than 0.08 s', () => {
    const fs: Frame[] = [];
    for (let i = 0; i < 6; i++) fs.push({ t: i * HOP, db: -20, midi: 67, cents: 0 });
    for (let i = 6; i < 40; i++) fs.push({ t: i * HOP, db: -90, midi: null, cents: 0 });
    expect(segment(fs)).toEqual([]);
  });

  it('returns [] for no frames', () => {
    expect(segment([])).toEqual([]);
  });
});

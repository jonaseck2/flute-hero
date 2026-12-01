import { describe, expect, it } from 'vitest';
import { articulationAt } from '../../src/audio/articulation';
import type { AnalysedFrame } from '../../src/audio/analyse';
import { NoteTracker } from '../../src/audio/tracker';

type Seg = { ms: number; midi: number | null; db: number; clarity?: number; masked?: boolean };

/** 10 ms frames, newest-sample time. */
function frames(spec: Seg[]): AnalysedFrame[] {
  const out: AnalysedFrame[] = [];
  let t = 0;
  for (const s of spec) {
    for (let i = 0; i < Math.round(s.ms / 10); i++, t += 10) {
      out.push({ t: t / 1000, db: s.db, midi: s.midi, cents: 0, clarity: s.clarity ?? (s.midi === null ? 0 : 0.99), masked: s.masked ?? false });
    }
  }
  return out;
}
/** Index of the first frame at `ms`. */
const at = (fs: AnalysedFrame[], ms: number): number => fs.findIndex((f) => f.t >= ms / 1000 - 1e-9);

describe('articulationAt', () => {
  it('no level dip before the onset: slurred', () => {
    const fs = frames([{ ms: 300, midi: 67, db: -20 }, { ms: 20, midi: null, db: -20, clarity: 0 }, { ms: 300, midi: 69, db: -20 }]);
    expect(articulationAt(fs, at(fs, 320))).toBe('slurred');
  });
  it('a 6 dB dip in the 60 ms before the onset: tongued', () => {
    const fs = frames([{ ms: 300, midi: 67, db: -20 }, { ms: 20, midi: null, db: -26, clarity: 0 }, { ms: 300, midi: 69, db: -20 }]);
    expect(articulationAt(fs, at(fs, 320))).toBe('tongued');
  });
  it('a 5 dB dip is not a dip', () => {
    const fs = frames([{ ms: 300, midi: 67, db: -20 }, { ms: 20, midi: null, db: -25, clarity: 0 }, { ms: 300, midi: 69, db: -20 }]);
    expect(articulationAt(fs, at(fs, 320))).toBe('slurred');
  });
  it('a dip more than 60 ms before the onset does not count', () => {
    const fs = frames([{ ms: 200, midi: 67, db: -20 }, { ms: 20, midi: 67, db: -30 }, { ms: 100, midi: 67, db: -20 }, { ms: 300, midi: 69, db: -20 }]);
    expect(articulationAt(fs, at(fs, 320))).toBe('slurred');
  });
  it('a masked frame is not a dip', () => {
    const fs = frames([{ ms: 300, midi: 67, db: -20 }, { ms: 20, midi: null, db: -60, clarity: 0, masked: true }, { ms: 300, midi: 69, db: -20 }]);
    expect(articulationAt(fs, at(fs, 320))).toBe('slurred');
  });
  it('an unclear attack (mean clarity over 50 ms below 0.70): tongued', () => {
    const fs = frames([{ ms: 300, midi: 67, db: -20 }, { ms: 50, midi: 69, db: -20, clarity: 0.4 }, { ms: 300, midi: 69, db: -20 }]);
    expect(articulationAt(fs, at(fs, 300))).toBe('tongued');
  });
});

describe('NoteTracker onset.slur', () => {
  const run = (spec: Seg[]) => {
    const tr = new NoteTracker();
    return frames(spec).flatMap((f) => tr.push(f)).filter((e) => e.type === 'onset');
  };
  it('a pitch change without a dip carries slur: true', () => {
    const e = run([{ ms: 300, midi: 67, db: -20 }, { ms: 300, midi: 69, db: -20 }]);
    expect(e).toHaveLength(2);
    expect(e[0]).not.toHaveProperty('slur'); // from silence: not classified
    expect(e[1]).toMatchObject({ midi: 69, slur: true });
  });
  it('a pitch change after a dip carries no slur', () => {
    const e = run([{ ms: 300, midi: 67, db: -20 }, { ms: 20, midi: null, db: -40, clarity: 0 }, { ms: 300, midi: 69, db: -20 }]);
    expect(e[1]).not.toHaveProperty('slur');
  });
  it('a repeat carries no slur', () => {
    const e = run([{ ms: 300, midi: 67, db: -20 }, { ms: 30, midi: 67, db: -32 }, { ms: 300, midi: 67, db: -20 }]);
    expect(e).toHaveLength(2);
    expect(e[1]).not.toHaveProperty('slur');
  });
});

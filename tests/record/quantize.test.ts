import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import type { Note } from '../../src/song/types';
import { estimateBpm, quantize } from '../../src/record/quantize';
import type { RawNote } from '../../src/record/segment';

/** Jitter seed. At 120 bpm +-40 ms is 0.08 beat, so a lone triplet beat is ambiguous for some seeds. */
const SEED = 1;

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const notesOf = (id: string): Note[] => (LIBRARY.find((s) => s.id === id) as { notes: Note[] }).notes;

// Invented melody, 15 notes: three groups of 1/3-beat notes among quarter and eighth notes.
// Beats are summed in twelfths so every value lies exactly on the 1/12 lattice.
const TRIPLET: Note[] = (() => {
  const pitches = [72, 74, 76, 67, 69, 71, 69, 71, 72, 74, 76, 74, 72, 71, 72];
  const twelfths = [12, 6, 6, 4, 4, 4, 12, 6, 6, 12, 4, 4, 4, 12, 24];
  let at = 0;
  return pitches.map((midi, i) => {
    const n = { midi, beat: at / 12, beats: (twelfths[i] as number) / 12 };
    at += twelfths[i] as number;
    return n;
  });
})();

const CASES: [string, Note[]][] = [
  ['jingle-bells', notesOf('jingle-bells')],
  ['var-tupp-ar-dod', notesOf('var-tupp-ar-dod')],
  ['tra-pa-nalen', notesOf('tra-pa-nalen')],
  ['invented triplets', TRIPLET],
];

/** Contiguous notes at bpm with seeded onset jitter of +-40 ms. */
function toRaws(notes: Note[], bpm: number, seed: number): RawNote[] {
  const rnd = mulberry32(seed);
  const spb = 60 / bpm;
  const onsets = notes.map((n) => n.beat * spb + (rnd() * 2 - 1) * 0.04);
  return notes.map((n, i) => {
    const end = i + 1 < notes.length ? (onsets[i + 1] as number) : (n.beat + n.beats) * spb;
    return { midi: n.midi, t: onsets[i] as number + 1.5, dur: end - (onsets[i] as number) };
  });
}

describe('quantize round trip', () => {
  for (const [name, notes] of CASES) {
    for (const bpm of [90, 120]) {
      it(`${name} at ${bpm} bpm with jitter`, () => {
        const q = quantize(toRaws(notes, bpm, SEED), bpm);
        expect(q).toEqual(notes.map((n) => ({ midi: n.midi, beat: n.beat, beats: n.beats })));
      });
    }
  }
});

describe('estimateBpm', () => {
  for (const [name, notes] of CASES) {
    for (const bpm of [90, 120]) {
      const raws = toRaws(notes, bpm, SEED);
      it(`${name} at ${bpm} with hint`, () => {
        expect(Math.abs(estimateBpm(raws, bpm) / bpm - 1)).toBeLessThanOrEqual(0.03);
      });
      it(`${name} at ${bpm} without hint`, () => {
        const est = estimateBpm(raws);
        const ok = [bpm, bpm * 2, bpm / 2].some((c) => Math.abs(est / c - 1) <= 0.03);
        expect(ok, `estimate ${est}`).toBe(true);
      });
    }
  }
});

describe('edge cases', () => {
  it('handles empty and single inputs', () => {
    expect(estimateBpm([])).toBe(100);
    expect(quantize([], 100)).toEqual([]);
    const one = quantize([{ midi: 67, t: 3.2, dur: 0.5 }], 120);
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ midi: 67, beat: 0 });
  });
});

describe('quantize invariants on random takes', () => {
  it('keeps beats strictly increasing, on the 1/12 lattice and without overlap', () => {
    const rnd = mulberry32(20261130);
    for (let run = 0; run < 2000; run++) {
      const n = 1 + Math.floor(rnd() * 30);
      const bpm = 50 + rnd() * 110;
      const raws: RawNote[] = [];
      let t = 1 + rnd();
      for (let i = 0; i < n; i++) {
        const gap = 0.05 + rnd() * 1.45;
        raws.push({ midi: 60 + Math.floor(rnd() * 20), t, dur: Math.min(gap, 0.05 + rnd() * 1.2) });
        t += gap;
      }
      const out = quantize(raws, bpm);
      expect(out).toHaveLength(n);
      out.forEach((note, i) => {
        const ctx = `run ${run} note ${i}`;
        expect(Number.isNaN(note.beat) || Number.isNaN(note.beats), ctx).toBe(false);
        expect(note.beats, ctx).toBeGreaterThan(0);
        expect(Math.abs(note.beat * 12 - Math.round(note.beat * 12)), ctx).toBeLessThan(1e-9);
        expect(Math.abs(note.beats * 12 - Math.round(note.beats * 12)), ctx).toBeLessThan(1e-9);
        expect(note.beats * 12, ctx).toBeGreaterThanOrEqual(1 - 1e-9);
        const next = out[i + 1];
        if (next) {
          expect(next.beat, ctx).toBeGreaterThan(note.beat);
          expect(note.beat + note.beats, ctx).toBeLessThanOrEqual(next.beat + 1e-9);
        }
      });
    }
  });
});

describe('estimateBpm hint window', () => {
  it('stays within 50-160 for a hint above 188', () => {
    const raws: RawNote[] = [0, 0.5, 1, 1.5].map((t) => ({ midi: 60, t, dur: 0.3 }));
    const bpm = estimateBpm(raws, 200);
    expect(bpm).toBeGreaterThanOrEqual(50);
    expect(bpm).toBeLessThanOrEqual(160);
    expect(bpm).toBeGreaterThan(130);
  });
});

describe('estimateBpm on humanised takes (tempo drift 6 %, jitter 30 ms, rushed short notes)', () => {
  // Measured 2026-12-01 over 37 library songs x 80/110 bpm x 4 seeds: old estimator 279/296 right,
  // 271/444 take pairs within 8 % of each other; this one 294/296 and 410/444.
  it('gets the tempo right (or x2, /2) and two takes of a song agree', async () => {
    const { humanRaws, HUMAN } = await import('./humanise');
    let right = 0, total = 0, agree = 0, pairs = 0;
    for (const s of LIBRARY) {
      for (const bpm of [80, 110]) {
        const ests = [1, 2, 3, 4].map((seed) => estimateBpm(humanRaws(s.notes.slice(0, 40), bpm, { ...HUMAN, seed })));
        for (const e of ests) {
          total++;
          if ([bpm, bpm * 2, bpm / 2].some((c) => Math.abs(e / c - 1) <= 0.08)) right++;
        }
        ests.forEach((e, i) => ests.slice(i + 1).forEach((f) => {
          pairs++;
          if (Math.abs(e / f - 1) <= 0.08) agree++;
        }));
      }
    }
    expect(right / total).toBeGreaterThanOrEqual(0.97);
    expect(agree / pairs).toBeGreaterThanOrEqual(0.88);
  });
});

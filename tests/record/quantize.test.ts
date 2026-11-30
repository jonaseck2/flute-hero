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

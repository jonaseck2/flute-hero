import { describe, expect, it } from 'vitest';
import { easyVersion, ornamentFolds } from '../../src/game/easyVersion';
import { LEVELS } from '../../src/game/levels';
import { structuralNotes } from '../../src/game/recognise';
import { LIBRARY } from '../../src/library/songs';
import type { Note, Song } from '../../src/song/types';

// bpm 100 at Easy tempo 0.7: a 0.25-beat note lasts 0.21 s (short), a 0.5-beat note 0.43 s (long).
const mk = (notes: Array<[number, number, number]>, over: Partial<Song> = {}): Song => ({
  id: 't', title: 't', bpm: 100, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'recorded', createdAt: 0,
  notes: notes.map(([midi, beat, beats]): Note => ({ midi, beat, beats })),
  ...over,
});
const T = LEVELS.easy.tempo;

describe('ornamentFolds: the ornament figures', () => {
  it('folds a neighbour note together with the repeat of the note before it', () => {
    // 60 62 60 with 62 a step above and 60 again after: the pair folds into the first 60.
    const s = mk([[60, 0, 1], [62, 1, 0.25], [60, 1.25, 0.25], [61, 1.5, 0.5], [62, 2, 1], [64, 3, 1]]);
    expect(ornamentFolds(s, T)).toEqual([1, 2]);
  });

  it('folds a passing note', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [64, 1.25, 0.75], [65, 2, 1], [67, 3, 1]]);
    expect(ornamentFolds(s, T)).toEqual([1]);
  });

  it('folds a step run of 3 into the note before it', () => {
    const s = mk([[60, 0, 1.25], [61, 1.25, 0.25], [62, 1.5, 0.25], [63, 1.75, 0.25], [64, 2, 1], [65, 3, 1]]);
    const f = ornamentFolds(s, T);
    expect(f).toHaveLength(2); // 1 in 3 of 6 notes
    expect(f.every((i) => [1, 2, 3].includes(i))).toBe(true);
    const e = easyVersion(s, T, [], { heavy: true });
    expect(e.song.notes[0]!.midi).toBe(60);
    expect(e.song.notes[0]!.beats).toBeGreaterThan(1.25);
  });

  it('keeps the main-beat note of a run that starts on a main beat, folds the rest', () => {
    const s = mk([[60, 0, 2], [61, 2, 0.25], [62, 2.25, 0.25], [63, 2.5, 0.25], [64, 2.75, 0.25], [65, 3, 1]]);
    const f = ornamentFolds(s, T);
    expect(f).not.toContain(1);
    expect(f.length).toBeGreaterThan(0);
    expect(f.every((i) => [2, 3, 4].includes(i))).toBe(true);
  });

  it('keeps the first note of a run when it sits on a half-beat', () => {
    // 61 is a passing note too, and would fold first (weakest position) without the run exception.
    const s = mk([[60, 0, 1.5], [61, 1.5, 0.25], [62, 1.75, 0.25], [63, 2, 0.25], [64, 2.25, 1.75]]);
    expect(ornamentFolds(s, T)).toEqual([2]);
  });

  it('keeps the note that leaves by a leap to a structural note', () => {
    // 63 closes a short run and leaps up to 70 on a main beat: 63 stays, the others may fold.
    const s = mk([[60, 0, 1.25], [61, 1.25, 0.25], [62, 1.5, 0.25], [63, 1.75, 0.25], [70, 2, 1], [65, 3, 1]]);
    const f = ornamentFolds(s, T);
    expect(f).not.toContain(3);
    expect(f).toEqual([1, 2]);
  });

  it('keeps a short contour extreme', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [66, 1.25, 0.25], [62, 1.5, 0.25], [61, 1.75, 0.25], [62, 2, 1], [60, 3, 1]]);
    expect(ornamentFolds(s, T)).not.toContain(2);
  });

  it('keeps the last note of a phrase', () => {
    // Two-bar phrases end after 2.25 beats of alternating short notes, then a rest.
    const notes: Array<[number, number, number]> = [];
    for (let b = 0; b < 4; b++) for (let k = 0; k < 10; k++) notes.push([60 + (k % 2), b * 4 + k * 0.25, 0.25]);
    const s = mk(notes);
    const last = notes.findIndex(([, bt]) => bt === 4 + 2.25);
    const f = ornamentFolds(s, T);
    expect(f.length).toBeGreaterThan(0);
    expect(f).not.toContain(last);
  });

  it('never folds a structural note, in any library song', () => {
    for (const s of LIBRARY) {
      const st = structuralNotes(s, T);
      for (const i of ornamentFolds(s, T)) expect(st.has(i), `${s.id} note ${i}`).toBe(false);
    }
  });

  it('never folds a note on a main beat', () => {
    const s = mk([[60, 0, 1], [61, 1, 1], [62, 2, 0.25], [63, 2.25, 0.25], [64, 2.5, 0.25], [65, 2.75, 0.25], [66, 3, 1]]);
    const f = ornamentFolds(s, T);
    expect(f).not.toContain(2); // beat 2 is a main beat in 4/4
    expect(f).not.toContain(0);
  });

  it('folds at most 1 in 3 notes of a bar', () => {
    const notes: Array<[number, number, number]> = [];
    for (let k = 0; k < 16; k++) notes.push([60 + k, k * 0.25, 0.25]);
    expect(ornamentFolds(mk(notes), T).length).toBeLessThanOrEqual(5);
    expect(ornamentFolds(mk(notes), T).length).toBeGreaterThan(0);
  });

  it('never makes two equal pitches neighbours', () => {
    // 62 sits between two 60s, but the second 60 is a main beat and stays: folding 62 would give 60 60.
    const s = mk([[60, 0, 1], [61, 1, 0.5], [60, 1.5, 0.25], [62, 1.75, 0.25], [60, 2, 1], [64, 3, 1]]);
    const f = ornamentFolds(s, T);
    expect(f).not.toContain(3);
  });

  it('heavy doubles the limit to 2 in 3 per bar', () => {
    const s = mk([[60, 0, 1], [61, 1, 0.25], [62, 1.25, 0.25], [63, 1.5, 0.25], [64, 1.75, 0.25], [65, 2, 1], [66, 3, 1]]);
    expect(ornamentFolds(s, T)).toHaveLength(2);
    expect(ornamentFolds(s, T, true)).toHaveLength(4);
  });
});

describe('easyVersion', () => {
  it('returns a song with no fast notes unchanged', () => {
    const s = mk([[60, 0, 1], [62, 1, 1], [64, 2, 1], [65, 3, 1]]);
    const r = easyVersion(s, T, []);
    expect(r.folded).toBe(0);
    expect(r.song).toBe(s);
  });

  it('keeps total length when a note folds, and reports folded and self', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [64, 1.25, 0.75], [65, 2, 1], [67, 3, 1]]);
    const r = easyVersion(s, T, [], { heavy: true });
    expect(r.folded).toBe(1);
    expect(r.song.notes).toHaveLength(4);
    expect(r.song.notes[0]!.beats).toBeCloseTo(1.25);
    const end = (x: Song) => Math.max(...x.notes.map((n) => n.beat + n.beats));
    expect(end(r.song)).toBeCloseTo(end(s));
  });

  it('a song whose reduction fails the gate comes back unchanged, with no fold', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [64, 1.25, 0.75], [65, 2, 1], [67, 3, 1]]);
    // A second song that is exactly the reduced tune: the reduction is now identified as that one.
    const twin = mk([[60, 0, 1.25], [64, 1.25, 0.75], [65, 2, 1], [67, 3, 1]], { id: 'twin' });
    const r = easyVersion(s, T, [twin]);
    expect(r.folded).toBe(0);
    expect(r.song).toBe(s);
  });

  it('a gated fold that passes reports its self score at or above the gate', () => {
    // Long song: one fold barely moves the score.
    const s = LIBRARY.find((x) => easyVersion(x, T).folded > 0)!;
    const r = easyVersion(s, T);
    expect(r.self).toBeGreaterThanOrEqual(0.68);
  });

  it('leaves Medium and Hard to the caller: a slow tempo folds nothing', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [64, 1.25, 0.75], [65, 2, 1], [67, 3, 1]]);
    expect(easyVersion(s, 0.4, []).folded).toBe(0);
  });
});

describe('easyVersion cache', () => {
  it('returns the same result object for the same song and tempo (the gate runs up to 10 matches)', () => {
    const s = LIBRARY.find((x) => x.id === 'british-grenadiers')!;
    expect(easyVersion(s, 0.7)).toBe(easyVersion(s, 0.7));
    expect(easyVersion(s, 0.7)).not.toBe(easyVersion(s, 0.8));
  });
});

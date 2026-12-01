import { describe, expect, it } from 'vitest';
import { easyVersion } from '../../src/game/easyVersion';
import { LEVELS } from '../../src/game/levels';
import type { Note, Song } from '../../src/song/types';

const mk = (notes: Note[], over: Partial<Song> = {}): Song => ({
  id: 't', title: 't', bpm: 100, notes, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'recorded', createdAt: 0, ...over,
});
const row = (...durs: number[]): Note[] => {
  let beat = 0;
  return durs.map((beats, i) => { const n = { midi: 60 + (i % 7), beat, beats }; beat += beats; return n; });
};
const T = LEVELS.easy.tempo;

describe('easyVersion', () => {
  it('returns a song with no fast notes unchanged', () => {
    const s = mk(row(1, 1, 1, 1, 2, 2));
    const r = easyVersion(s, T);
    expect(r.folded).toBe(0);
    expect(r.song).toBe(s);
  });

  it('folds a weak-beat sixteenth into the note before it and keeps total length', () => {
    // 4/4: sixteenth at beat 1.5 (position 1.5, not a main beat) in a bar of 6 notes.
    const s = mk(row(1, 0.5, 0.25, 0.25, 1, 1));
    const r = easyVersion(s, T);
    expect(r.folded).toBe(2);
    expect(r.song.notes.length).toBe(4);
    expect(r.song.notes[1]!.beats).toBeCloseTo(1);
    const end = (x: Song) => Math.max(...x.notes.map((n) => n.beat + n.beats));
    expect(end(r.song)).toBeCloseTo(end(s));
  });

  it('never folds a note on a main beat', () => {
    // 4/4 main beats are 0 and 2. The sixteenths at beat 2 and 3 sit on / off the main beat.
    const s = mk(row(1, 1, 0.25, 0.25, 0.25, 0.25, 1, 1, 1, 1));
    const r = easyVersion(s, T);
    expect(r.folded).toBeGreaterThan(0);
    expect(r.song.notes.some((n) => n.beat === 2)).toBe(true);
    expect(r.song.notes.some((n) => n.beat === 0)).toBe(true);
  });

  it('keeps a lone short note that sits on a main beat', () => {
    const s = mk(row(1, 1, 0.25, 0.75, 1, 1, 1));
    expect(easyVersion(s, T).folded).toBe(0);
  });

  it('folds at most 1 in 3 notes of a bar', () => {
    const s = mk(row(0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.25));
    const r = easyVersion(s, T);
    // 16 notes in a 4-beat bar: at most 5 fold; the 2 strong beats keep their notes.
    expect(r.folded).toBeLessThanOrEqual(5);
    expect(r.folded).toBeGreaterThan(0);
  });

  it('folds a leading short note into the first kept note', () => {
    // Pickup bar of 1.25 beats: three notes, the first a sixteenth on a weak position.
    const s = mk(row(0.25, 0.5, 0.5, 1, 1, 1, 1, 1), { pickupBeats: 1.25 });
    const r = easyVersion(s, T);
    expect(r.folded).toBe(1);
    expect(r.song.notes[0]).toEqual({ midi: s.notes[1]!.midi, beat: 0, beats: 0.75 });
  });

  it('keeps a note whose fold would put two equal pitches side by side', () => {
    const notes: Note[] = [
      { midi: 60, beat: 0, beats: 1 }, { midi: 62, beat: 1, beats: 0.25 }, { midi: 60, beat: 1.25, beats: 0.75 },
      { midi: 60, beat: 2, beats: 1 }, { midi: 62, beat: 3, beats: 1 }, { midi: 64, beat: 4, beats: 1 },
    ];
    const s = mk(notes);
    const r = easyVersion(s, T);
    expect(r.folded).toBe(0);
    expect(r.song).toBe(s);
  });

  it('skips a fold that makes an equal-pitch pair and takes another candidate in the bar', () => {
    const notes: Note[] = [
      { midi: 60, beat: 0, beats: 1 }, { midi: 62, beat: 1, beats: 0.25 }, { midi: 64, beat: 1.25, beats: 0.75 },
      { midi: 60, beat: 2, beats: 1 }, { midi: 67, beat: 3, beats: 0.25 }, { midi: 60, beat: 3.25, beats: 0.75 },
    ];
    const r = easyVersion(mk(notes), T);
    expect(r.folded).toBe(1);
    expect(r.song.notes.map((n) => n.midi)).toEqual([60, 64, 60, 67, 60]);
    expect(r.song.notes[0]!.beats).toBeCloseTo(1.25);
  });

  it('leaves Medium and Hard to the caller: a slow tempo folds nothing', () => {
    const s = mk(row(1, 0.5, 0.25, 0.25, 1, 1));
    expect(easyVersion(s, 0.4).folded).toBe(0);
  });
});

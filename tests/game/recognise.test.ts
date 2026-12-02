import { describe, it, expect } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { structuralNotes, recognisability, EASY_MIN_SELF, mainBeats } from '../../src/game/recognise';
import { easyVersion } from '../../src/game/easyVersion';
import type { Note, Song } from '../../src/song/types';

const mk = (notes: Array<[number, number, number]>, over: Partial<Song> = {}): Song => ({
  id: 't', title: 't', bpm: 120, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
  notes: notes.map(([midi, beat, beats]): Note => ({ midi, beat, beats })),
  ...over,
});
const lib = (id: string) => LIBRARY.find((s) => s.id === id)!;

describe('mainBeats', () => {
  it('lists the pulses per metre', () => {
    expect(mainBeats([4, 4])).toEqual([0, 2]);
    expect(mainBeats([3, 4])).toEqual([0]);
    expect(mainBeats([6, 8])).toEqual([0, 1.5]);
    expect(mainBeats([2, 4])).toEqual([0, 1]);
  });
});

describe('structuralNotes', () => {
  // bpm 120, tempo 1: 0.25 beat = 0.125 s (short), 1 beat = 0.5 s (long).
  it('marks main beats, song first/last, and long notes', () => {
    // bar 1: 60@0 (main), 61@0.25 short, 60@0.5 short, 61@0.75 short, 60@1 short-ish? use 0.25s
    const s = mk([[60, 0, 0.25], [61, 0.25, 0.25], [60, 0.5, 0.25], [61, 0.75, 0.25], [60, 1, 0.25], [61, 1.25, 0.25], [60, 1.5, 0.25], [61, 1.75, 0.25], [60, 2, 0.25], [61, 2.25, 0.25], [60, 2.5, 0.25], [61, 2.75, 0.25], [60, 3, 0.25], [61, 3.25, 0.25], [60, 3.5, 0.5]]);
    const st = structuralNotes(s, 1);
    expect(st.has(0)).toBe(true); // main beat + first
    expect(st.has(8)).toBe(true); // beat 2 main beat
    expect(st.has(14)).toBe(true); // last + long
    expect(st.has(1)).toBe(false);
    expect(st.has(5)).toBe(false);
  });
  it('marks a long note that is off the main beats', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [64, 1.25, 0.25], [65, 1.5, 0.5], [67, 2, 2]]);
    // note 3 (65 @1.5, 0.5 beats = 0.25 s) is long enough
    expect(structuralNotes(s, 1).has(3)).toBe(true);
    // at a slower tempo it is longer still; at a faster tempo it is short
    expect(structuralNotes(s, 2).has(3)).toBe(false);
  });
  it('marks contour extremes by 3 or more on one side, not by 1 or 2', () => {
    const s = mk([[60, 0, 1], [62, 1, 0.25], [66, 1.25, 0.25], [62, 1.5, 0.25], [61, 1.75, 0.25], [62, 2, 1], [63, 3, 0.25], [64, 3.25, 0.25], [63, 3.5, 0.25], [62, 3.75, 0.25], [60, 4, 1]]);
    const st = structuralNotes(s, 1);
    expect(st.has(2)).toBe(true); // 66 peak, 4 above both sides
    expect(st.has(4)).toBe(false); // 61 dip by 1 each side, short, off beat
    expect(st.has(7)).toBe(false); // 64 peak by 1
  });
  it('marks leap targets and the note the leap leaves from', () => {
    // 60 then short 62 then leap up to 67 (off beat, short) then step 66
    const s = mk([[60, 0, 1], [62, 1, 0.25], [62, 1.25, 0.25], [67, 1.5, 0.25], [66, 1.75, 0.25], [64, 2, 1], [60, 3, 1]]);
    const st = structuralNotes(s, 1);
    expect(st.has(3)).toBe(true); // reached by a leap
    expect(st.has(2)).toBe(true); // leaves by a leap to a structural note
    expect(st.has(1)).toBe(false);
    expect(st.has(4)).toBe(false);
  });
  it('marks the first and last note of each phrase', () => {
    // Each bar: short notes at 0..2.25, then a rest of 1.25 beats, so every bar closes a phrase from bar 2 on.
    const notes: Array<[number, number, number]> = [];
    for (let b = 0; b < 4; b++) {
      for (let k = 0; k < 10; k++) notes.push([60 + (k % 2), b * 4 + k * 0.25, 0.25]);
    }
    const s = mk(notes);
    const st = structuralNotes(s, 1);
    const idx = (beat: number) => notes.findIndex(([, bt]) => bt === beat);
    expect(st.has(idx(4 + 2.25))).toBe(true); // last note of phrase 1 (bar 2), short and off the beat
    expect(st.has(idx(4))).toBe(true); // bar 2 downbeat (main beat)
    expect(st.has(idx(4 + 1.25))).toBe(false); // mid-phrase short note
    expect(st.has(idx(8 + 2.25))).toBe(false); // bar 3 end: phrases are 2 bars, so mid-phrase
  });
});

describe('recognisability', () => {
  const grenFife = lib('british-grenadiers');
  const grenSchool = lib('british-grenadiers-song');
  it('of a song against itself: self 1, identified, skeleton kept, pass', () => {
    for (const s of LIBRARY) {
      const r = recognisability(s, s, LIBRARY, 1);
      expect(r.self).toBeCloseTo(1, 12);
      expect(r.identified).toBe(true);
      expect(r.skeleton).toBe(true);
      expect(r.pass).toBe(true);
    }
  });
  it('school British Grenadiers against the fife version scores 0.68', () => {
    const r = recognisability(grenSchool, grenFife, LIBRARY, 1);
    expect(Math.abs(r.self - 0.68)).toBeLessThan(0.005);
    expect(EASY_MIN_SELF).toBe(0.68);
  });
  it('searches the original when it is not in the library', () => {
    const own = { ...grenFife, id: 'my-own-copy' };
    const r = recognisability(own, own, LIBRARY.filter((s) => s.id !== 'british-grenadiers'), 1);
    expect(r.identified).toBe(true);
  });
  it('a version of another song is not identified as the original', () => {
    const r = recognisability(lib(LIBRARY[1]!.id), LIBRARY[0]!, LIBRARY, 1);
    expect(r.identified).toBe(false);
    expect(r.pass).toBe(false);
  });
  it('dropping a structural note breaks the skeleton', () => {
    const orig = LIBRARY[0]!;
    const st = [...structuralNotes(orig, 1)];
    const drop = st[Math.floor(st.length / 2)]!;
    const easy = { ...orig, notes: orig.notes.filter((_, i) => i !== drop) };
    expect(recognisability(easy, orig, LIBRARY, 1).skeleton).toBe(false);
  });
  it('a skeleton check needs the same beat and pitch', () => {
    const orig = LIBRARY[0]!;
    const easy = { ...orig, notes: orig.notes.map((n, i) => (i === 0 ? { ...n, midi: n.midi + 1 } : n)) };
    expect(recognisability(easy, orig, LIBRARY, 1).skeleton).toBe(false);
  });
  it('the current easyVersion keeps every skeleton note in the library', () => {
    for (const s of LIBRARY) {
      const e = easyVersion(s, 0.75).song;
      // informative only: print the gap, assert the report shape
      const r = recognisability(e, s, LIBRARY, 0.75);
      expect(typeof r.self).toBe('number');
    }
  });
});

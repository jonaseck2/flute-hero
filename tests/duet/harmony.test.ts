import { describe, expect, it } from 'vitest';
import { harmonyParts } from '../../src/duet/harmony';
import { DUET_MAX_PARTS } from '../../src/duet/duetConfig';
import { LIBRARY } from '../../src/library/songs';
import { isValidSong } from '../../src/song/validate';
import type { Song } from '../../src/song/types';

const counts = Array.from({ length: Math.max(2, DUET_MAX_PARTS) - 1 }, (_, i) => i + 2);

describe('harmonyParts', () => {
  for (const s of LIBRARY) {
    for (const n of counts) {
      it(`${s.id}, ${n} parts: valid, same rhythm, no unison/octave/twelfth`, () => {
        const parts = harmonyParts(s, n);
        expect(parts).toHaveLength(n);
        expect(parts[0]).toBe(s);
        for (const p of parts) {
          expect(isValidSong(p)).toBe(true);
          expect(p.notes.map((x) => [x.beat, x.beats])).toEqual(s.notes.map((x) => [x.beat, x.beats]));
        }
        const bad: string[] = [];
        s.notes.forEach((_, i) => {
          for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
            const iv = Math.abs(parts[a]!.notes[i]!.midi - parts[b]!.notes[i]!.midi);
            if (iv === 0 || iv === 12 || iv === 19 || iv === 24) bad.push(`note ${i} parts ${a}/${b} iv ${iv}`);
          }
        });
        expect(bad).toEqual([]);
      });
    }
  }

  it('part 2 of a C-major scale is the scale a third below', () => {
    const scale: Song = {
      id: 'scale', title: 'scale', bpm: 90, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
      notes: [72, 74, 76, 77, 79, 81, 83, 84].map((midi, i) => ({ midi, beat: i, beats: 1 })),
    };
    expect(harmonyParts(scale, 2)[1]!.notes.map((n) => n.midi)).toEqual([69, 71, 72, 74, 76, 77, 79, 81]);
  });

  it('part 2 stays in range where the third would fall below 60', () => {
    const low: Song = {
      id: 'low', title: 'low', bpm: 90, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
      notes: [60, 62, 64].map((midi, i) => ({ midi, beat: i, beats: 1 })),
    };
    const p2 = harmonyParts(low, 2)[1]!;
    expect(isValidSong(p2)).toBe(true);
    expect(p2.notes.map((n) => n.midi)).toEqual([69, 71, 60]);
  });
});

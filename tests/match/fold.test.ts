import { describe, it, expect } from 'vitest';
import { foldTranspose, adoptLibrary } from '../../src/match/matcher';
import type { Song } from '../../src/song/types';

const song = (...midis: number[]): Song => ({
  id: 'x', title: 'x', bpm: 100, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
  notes: midis.map((midi, i) => ({ midi, beat: i, beats: 1 })),
});

describe('foldTranspose', () => {
  it('keeps a shift that already fits', () => {
    expect(foldTranspose(song(65, 72), 2)).toBe(2);
  });
  it('lowers by an octave when notes would pass 86', () => {
    expect(foldTranspose(song(72, 80), 9)).toBe(-3);
  });
  it('raises by an octave when notes would fall below 60', () => {
    expect(foldTranspose(song(62, 67), -5)).toBe(7);
  });
  it('falls back to transpose % 12 nearest 0 when the range is too wide', () => {
    expect(foldTranspose(song(60, 86), 14)).toBe(2);
    expect(foldTranspose(song(60, 86), 7)).toBe(-5);
    expect(foldTranspose(song(60, 86), -14)).toBe(-2);
  });
});

describe('adoptLibrary rounding and key', () => {
  it('rounds a half-step transpose so every midi is an integer in 60-86', () => {
    const lib = song(65, 72, 79);
    const t = foldTranspose(lib, 1.5);
    const adopted = adoptLibrary(lib, t);
    for (const n of adopted.notes) {
      expect(Number.isInteger(n.midi)).toBe(true);
      expect(n.midi).toBeGreaterThanOrEqual(60);
      expect(n.midi).toBeLessThanOrEqual(86);
    }
  });
  it('adoptLibrary rounds an unfolded fractional transpose', () => {
    const adopted = adoptLibrary(song(65, 72), 1.5);
    expect(adopted.notes.every((n) => Number.isInteger(n.midi))).toBe(true);
  });
  it('recomputes keySig from the shifted notes', () => {
    const lib = { ...song(65, 67, 69), keySig: 0 };
    expect(adoptLibrary(lib, 1).keySig).toBe(1); // 66 = F-sharp
    const lib2 = { ...song(65, 67), keySig: 1 };
    expect(adoptLibrary(lib2, 0).keySig).toBe(0);
  });
});

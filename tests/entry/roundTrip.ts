import { expect } from 'vitest';
import type { Song } from '../../src/song/types';

/** Notes on the 1/12-beat lattice as integers, so float drift in the library cannot hide a loss. */
export const lattice = (s: Pick<Song, 'notes'>): [number, number, number][] =>
  s.notes.map((n) => [n.midi, Math.round(n.beat * 12), Math.round(n.beats * 12)]);

export function expectSameSong(got: Song | null, want: Song): void {
  expect(got).not.toBeNull();
  if (!got) return;
  expect(lattice(got)).toEqual(lattice(want));
  // Imported notes sit exactly on the lattice.
  for (const n of got.notes) {
    expect(n.beat * 12).toBe(Math.round(n.beat * 12));
    expect(n.beats * 12).toBe(Math.round(n.beats * 12));
  }
  expect(got.bpm).toBe(want.bpm);
  expect(got.timeSig).toEqual(want.timeSig);
  expect(got.keySig).toBe(want.keySig);
  expect(got.pickupBeats).toBe(want.pickupBeats);
}

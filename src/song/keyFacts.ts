import type { Song } from './types';
import { fingeringFor } from './fingering';
import { fitSong, type Instrument } from './instruments';
import { hintName } from './noteNames';
import { transposeSong } from './transpose';

export type KeyFacts = {
  shift: number;
  /** "G major". */
  name: string;
  /** Lowest to highest written note of the fitted song, "F♯4–C6". */
  range: string;
  /** Highest written note (midi). */
  top: number;
  /** Notes that need the thumb half-hole, counted per occurrence. */
  halfThumb: number;
};

const SHARP_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯'];
const FLAT_KEYS = ['C', 'F', 'B♭', 'E♭', 'A♭', 'D♭', 'G♭'];

/** Major tonic for a key signature (sharps positive, flats negative). */
export const keyTonic = (keySig: number): string => (keySig >= 0 ? SHARP_KEYS : FLAT_KEYS)[Math.min(6, Math.abs(keySig))]!;

export const noteWithOctave = (midi: number, keySig: number): string => `${hintName(midi, keySig)}${Math.floor(midi / 12) - 1}`;

/** What the player gets in key `k`: the song moved by k, then fitted to the instrument. */
export function keyFacts(song: Song, k: number, inst: Instrument): KeyFacts {
  const fit = fitSong(transposeSong(song, k), inst).song;
  const midis = fit.notes.map((n) => n.midi);
  const low = Math.min(...midis);
  const top = Math.max(...midis);
  return {
    shift: k,
    name: `${keyTonic(fit.keySig)} major`,
    range: midis.length ? `${noteWithOctave(low, fit.keySig)}–${noteWithOctave(top, fit.keySig)}` : '',
    top,
    halfThumb: midis.filter((m) => fingeringFor(m, inst)?.thumb === 0.5).length,
  };
}

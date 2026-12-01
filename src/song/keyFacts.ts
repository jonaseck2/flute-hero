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

const SHARP_MINORS = ['A', 'E', 'B', 'F♯', 'C♯', 'G♯', 'D♯'];
const FLAT_MINORS = ['A', 'D', 'G', 'C', 'F', 'B♭', 'E♭'];

/** Relative minor tonic for a key signature. */
export const minorTonic = (keySig: number): string => (keySig >= 0 ? SHARP_MINORS : FLAT_MINORS)[Math.min(6, Math.abs(keySig))]!;

/** "G major", or "E minor" when the last note's pitch class is the relative minor tonic. */
export function keyLabel(keySig: number, lastMidi: number | null): string {
  const minorPc = ((((keySig * 7) % 12) + 9) % 12 + 12) % 12;
  if (lastMidi !== null && ((lastMidi % 12) + 12) % 12 === minorPc) return `${minorTonic(keySig)} minor`;
  return `${keyTonic(keySig)} major`;
}

export const noteWithOctave = (midi: number, keySig: number): string => `${hintName(midi, keySig)}${Math.floor(midi / 12) - 1}`;

/** What the player gets in key `k`: the song moved by k, then fitted to the instrument. */
export function keyFacts(song: Song, k: number, inst: Instrument): KeyFacts {
  const fit = fitSong(transposeSong(song, k), inst).song;
  const midis = fit.notes.map((n) => n.midi);
  const low = Math.min(...midis);
  const top = Math.max(...midis);
  return {
    shift: k,
    name: keyLabel(fit.keySig, fit.notes.length ? fit.notes[fit.notes.length - 1]!.midi : null),
    range: midis.length ? `${noteWithOctave(low, fit.keySig)}–${noteWithOctave(top, fit.keySig)}` : '',
    top,
    halfThumb: midis.filter((m) => fingeringFor(m, inst)?.thumb === 0.5).length,
  };
}

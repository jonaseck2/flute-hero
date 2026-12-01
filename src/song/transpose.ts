import type { Song } from './types';
import type { Store } from '../storage/store';
import { fitSong, type Instrument } from './instruments';
import { isOn } from '../features';

export type Range = { low: number; high: number };
export const MAX_TRANSPOSE = 12;

/** The written range of an instrument as bestKey takes it. */
export const rangeOf = (inst: Instrument): Range => ({ low: inst.range[0], high: inst.range[1] });

/** Sharps count after k semitones up (a fifth adds one sharp, so k adds 7k), wrapped into -6..6. A tie at 6 takes flats when moving down. */
function shiftKeySig(keySig: number, k: number): number {
  if (k % 12 === 0) return keySig; // an octave keeps the key, including a stored 7 or -7
  const m = (((keySig + 7 * k) % 12) + 12) % 12;
  if (m === 6) return k < 0 ? -6 : 6;
  return m > 6 ? m - 12 : m;
}

/** Notes moved by k semitones and the key signature moved with them. Pure. */
export function transposeSong(song: Song, k: number): Song {
  if (k === 0) return song;
  return { ...song, notes: song.notes.map((n) => ({ ...n, midi: n.midi + k })), keySig: shiftKeySig(song.keySig, k) };
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** Notes outside the major scale that a key signature names. */
function outOfKey(song: Song, keySig: number): number {
  const tonic = (((keySig * 7) % 12) + 12) % 12;
  return song.notes.filter((n) => !MAJOR.includes((((n.midi - tonic) % 12) + 12) % 12)).length;
}

/**
 * The key shift k in -12..12 that puts every note in `range`. A song that already fits stays as written (0).
 * Otherwise: fewest sharps or flats, then fewest out-of-key notes, then smallest |k|. Null when no k fits.
 */
export function bestKey(song: Song, range: Range): number | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const n of song.notes) {
    if (n.midi < lo) lo = n.midi;
    if (n.midi > hi) hi = n.midi;
  }
  const fits = (k: number): boolean => lo + k >= range.low && hi + k <= range.high;
  if (fits(0)) return 0;
  let best: { k: number; sig: number; out: number } | null = null;
  for (let k = -MAX_TRANSPOSE; k <= MAX_TRANSPOSE; k++) {
    if (!fits(k)) continue;
    const t = transposeSong(song, k);
    const cand = { k, sig: Math.abs(t.keySig), out: outOfKey(t, t.keySig) };
    if (!best || cand.sig < best.sig || (cand.sig === best.sig && (cand.out < best.out || (cand.out === best.out && Math.abs(k) < Math.abs(best.k))))) best = cand;
  }
  return best ? best.k : null;
}

/** The user's key shift for a song, 0 when the feature is off. */
export const userShift = (store: Store, song: Song): number => (isOn(store, 'transpose') ? store.getTranspose(song.id) : 0);

/**
 * The song as the user wants it: stored notes moved by the stored key shift. Play, Listen and share start here.
 * The instrument octave fit (`fitSong`) runs after, on this result. Progress stays keyed by `song.id`.
 */
export const effectiveSong = (store: Store, song: Song): Song => transposeSong(song, userShift(store, song));

/** Total semitones from the stored song to what the player reads: the user shift plus the instrument fit. */
export const totalShift = (store: Store, song: Song, inst: Instrument): number =>
  userShift(store, song) + fitSong(effectiveSong(store, song), inst).shift;

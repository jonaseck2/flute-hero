import { ALTO, BAROQUE, type Fingering } from './fingering';
import type { Song } from './types';

export type InstrumentId = 'soprano' | 'alto' | 'tenor';

/**
 * `fmin`/`fmax` bound the YIN search in Hz. Written = sounding + `writtenOffset`.
 * `range` is the written range. `shifts` are the fit candidates in tie order.
 */
export type Instrument = {
  id: InstrumentId;
  fmin: number;
  fmax: number;
  writtenOffset: number;
  range: [number, number];
  shifts: number[];
  fingering: Record<number, Fingering>;
};

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  soprano: { id: 'soprano', fmin: 400, fmax: 2600, writtenOffset: -12, range: [60, 86], shifts: [0, 12, -12], fingering: BAROQUE },
  alto: { id: 'alto', fmin: 330, fmax: 1700, writtenOffset: 0, range: [65, 91], shifts: [0, 12, -12, 7, -5], fingering: ALTO },
  tenor: { id: 'tenor', fmin: 240, fmax: 1250, writtenOffset: 0, range: [60, 86], shifts: [0, 12, -12], fingering: BAROQUE },
};

export const SOPRANO = INSTRUMENTS.soprano;

/** Wraps a sharps count: 7 becomes -5 (a fifth shift adds one sharp). */
const wrapKeySig = (k: number): number => (k > 6 ? k - 12 : k < -6 ? k + 12 : k);

/**
 * Transposes a song into the instrument's range with the fewest notes outside it.
 * A tie goes to the earlier candidate. Pure: the input song is not changed.
 */
export function fitSong(song: Song, inst: Instrument): { song: Song; shift: number } {
  const [lo, hi] = inst.range;
  let best = inst.shifts[0] ?? 0;
  let bestOut = Infinity;
  for (const s of inst.shifts) {
    const out = song.notes.filter((n) => n.midi + s < lo || n.midi + s > hi).length;
    if (out < bestOut) {
      best = s;
      bestOut = out;
    }
  }
  if (best === 0) return { song, shift: 0 };
  const fifth = best === 7 || best === -5;
  return {
    song: {
      ...song,
      notes: song.notes.map((n) => ({ ...n, midi: n.midi + best })),
      keySig: fifth ? wrapKeySig(song.keySig + 1) : song.keySig,
    },
    shift: best,
  };
}

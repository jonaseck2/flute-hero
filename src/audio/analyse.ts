import { yin } from './yin';
import { freqToWritten, levelDb, minLevelDb, SILENCE_DB } from './pitch';
import type { Frame } from './tracker';
import type { DrumMask } from './drumMask';
import { strikeLevel } from './strike';
import { SOPRANO, type Instrument } from '../song/instruments';

/** One instrument, or a function of the frame time (seconds on the frame clock) for a shared microphone. */
export type InstrumentAt = Instrument | ((t: number) => Instrument);

/** Resolves an `InstrumentAt` for the frame at time `t`. */
export function resolveInstrument(inst: InstrumentAt, t: number): Instrument {
  return typeof inst === 'function' ? inst(t) : inst;
}

/**
 * The app's own melody notes, in written pitch. Frames whose detected pitch is within `cents` of any `midi` are
 * reported as silent. `expect` (the written harmony note the player should play) narrows the YIN search to
 * 3 semitones around it, so the melody, a third or sixth away, is mostly outside the search.
 */
export interface Exclude {
  midi: number[];
  cents: 50;
  expect?: number;
}

/** `masked` is always set by analyseFrame (false without a mask). */
export type AnalysedFrame = Frame & { clarity: number };

/**
 * One analysis frame, shared by the microphone and the offline test harness: level over the last
 * 10 ms gates silence, YIN on the whole buffer gives pitch and clarity. Clarity is 0 when no pitch.
 * `mask` marks frames inside a drum-hit window as masked. The instrument sets the YIN search range (`fmin`/`fmax`) and the written offset.
 * `span` (samples since the previous frame) adds `dipDb`, the lowest 10 ms level over them, so a dip shorter than the
 * frame interval is seen wherever the frames fall. `levelBuf` (newest sample last, default `buf`) is searched for it: a
 * longer buffer covers a dropped frame, as a 2048-sample buffer holds only 43-46 ms.
 */
export function analyseFrame(buf: Float32Array, sampleRate: number, t: number, inst: Instrument = SOPRANO, mask?: DrumMask, exclude?: Exclude, span?: number, levelBuf: Float32Array = buf): AnalysedFrame {
  const db = levelDb(buf, sampleRate);
  const dip = span === undefined ? {} : { dipDb: minLevelDb(levelBuf, sampleRate, span), ...(inst.struck ? { strike: strikeLevel(levelBuf, sampleRate, span) } : {}) };
  let midi: number | null = null;
  let cents = 0;
  let clarity = 0;
  if (db >= SILENCE_DB) {
    let fmin = inst.fmin;
    let fmax = inst.fmax;
    if (exclude?.expect !== undefined) {
      const f = 440 * 2 ** ((exclude.expect - inst.writtenOffset - 69) / 12);
      fmin = Math.max(fmin, f / 2 ** (3 / 12));
      fmax = Math.min(fmax, f * 2 ** (3 / 12));
    }
    const r = fmin < fmax ? yin(buf, sampleRate, { fmin, fmax }) : null;
    if (r) {
      ({ midi, cents } = freqToWritten(r.freq, inst.writtenOffset));
      clarity = r.clarity;
      if (exclude && exclude.midi.some((m) => Math.abs((midi! + cents / 100 - m) * 100) <= exclude.cents)) {
        return { t, db: SILENCE_DB - 20, ...(span === undefined ? {} : { dipDb: SILENCE_DB - 20 }), midi: null, cents: 0, clarity: 0, masked: mask?.covers(t) ?? false };
      }
    }
  }
  return { t, db, ...dip, midi, cents, clarity, masked: mask?.covers(t) ?? false };
}

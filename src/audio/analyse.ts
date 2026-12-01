import { yin } from './yin';
import { freqToWritten, levelDb, SILENCE_DB } from './pitch';
import type { Frame } from './tracker';
import type { DrumMask } from './drumMask';
import { SOPRANO, type Instrument } from '../song/instruments';

/** One instrument, or a function of the frame time (seconds on the frame clock) for a shared microphone. */
export type InstrumentAt = Instrument | ((t: number) => Instrument);

/** Resolves an `InstrumentAt` for the frame at time `t`. */
export function resolveInstrument(inst: InstrumentAt, t: number): Instrument {
  return typeof inst === 'function' ? inst(t) : inst;
}

/** `masked` is always set by analyseFrame (false without a mask). */
export type AnalysedFrame = Frame & { clarity: number };

/**
 * One analysis frame, shared by the microphone and the offline test harness: level over the last
 * 10 ms gates silence, YIN on the whole buffer gives pitch and clarity. Clarity is 0 when no pitch.
 * `mask` marks frames inside a drum-hit window as masked. The instrument sets the YIN search range (`fmin`/`fmax`) and the written offset.
 */
export function analyseFrame(buf: Float32Array, sampleRate: number, t: number, inst: Instrument = SOPRANO, mask?: DrumMask): AnalysedFrame {
  const db = levelDb(buf, sampleRate);
  let midi: number | null = null;
  let cents = 0;
  let clarity = 0;
  if (db >= SILENCE_DB) {
    const r = yin(buf, sampleRate, { fmin: inst.fmin, fmax: inst.fmax });
    if (r) {
      ({ midi, cents } = freqToWritten(r.freq, inst.writtenOffset));
      clarity = r.clarity;
    }
  }
  return { t, db, midi, cents, clarity, masked: mask?.covers(t) ?? false };
}

export const SILENCE_DB = -45;

export function rmsDb(buf: Float32Array): number {
  let s = 0;
  for (const v of buf) s += v * v;
  const rms = Math.sqrt(s / buf.length);
  return 20 * Math.log10(rms);
}

/** Level of the most recent windowMs of the buffer, so a short dip is not smeared over the whole analyser window. */
export function levelDb(buf: Float32Array, sampleRate: number, windowMs = 10): number {
  const n = Math.min(buf.length, Math.max(1, Math.round((sampleRate * windowMs) / 1000)));
  return rmsDb(buf.subarray(buf.length - n));
}

/**
 * Lowest level of any `windowMs` window that ends within the newest `span` samples (1 ms steps, the newest end
 * included). The app reads the analyser once per animation frame, so `span` = samples since the previous frame
 * makes a short dip visible wherever the frames fall. With `span` 0 it equals levelDb.
 */
export function minLevelDb(buf: Float32Array, sampleRate: number, span: number, windowMs = 10): number {
  const n = Math.min(buf.length, Math.max(1, Math.round((sampleRate * windowMs) / 1000)));
  const reach = Number.isFinite(span) ? Math.max(0, Math.min(Math.round(span), buf.length - n)) : 0;
  const step = Math.max(1, Math.round(sampleRate / 1000));
  let min = Infinity;
  for (let back = 0; back <= reach; back += step) {
    const end = buf.length - back;
    min = Math.min(min, rmsDb(buf.subarray(end - n, end)));
  }
  return min;
}

/** The level a dip check reads: a frame's lowest level since the previous frame (`dipDb`) when known, else `db`. */
export const dipLevel = (f: { db: number; dipDb?: number }): number => f.dipDb ?? f.db;

/**
 * Written note for a sounding frequency: sounding MIDI plus `writtenOffset`. The default −12 is the
 * soprano recorder (it sounds an octave above written). Alto and tenor use 0. A piano that is out of tune has a
 * fraction of a semitone, so the rounding comes after the offset.
 */
export function freqToWritten(freq: number, writtenOffset = -12): { midi: number; cents: number } {
  const midiF = 69 + 12 * Math.log2(freq / 440) + writtenOffset;
  const midi = Math.round(midiF);
  return { midi, cents: (midiF - midi) * 100 };
}

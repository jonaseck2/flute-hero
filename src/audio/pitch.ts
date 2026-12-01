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
 * Written note for a sounding frequency: sounding MIDI plus `writtenOffset`. The default −12 is the
 * soprano recorder (it sounds an octave above written). Alto and tenor use 0.
 */
export function freqToWritten(freq: number, writtenOffset = -12): { midi: number; cents: number } {
  const midiF = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(midiF);
  return { midi: midi + writtenOffset, cents: (midiF - midi) * 100 };
}

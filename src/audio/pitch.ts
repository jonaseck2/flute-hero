export const SILENCE_DB = -45;

export function rmsDb(buf: Float32Array): number {
  let s = 0;
  for (const v of buf) s += v * v;
  const rms = Math.sqrt(s / buf.length);
  return 20 * Math.log10(rms);
}

/** Written soprano-recorder note for a sounding frequency: sounding MIDI minus 12. */
export function freqToWritten(freq: number): { midi: number; cents: number } {
  const midiF = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(midiF);
  return { midi: midi - 12, cents: (midiF - midi) * 100 };
}

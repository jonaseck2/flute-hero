import { LIBRARY } from '../library/songs';

/** One key to press: `t` and `hold` in seconds from the start of the recording. */
export type PianoStep = { section: string; t: number; hold: number; midi: number };

const LEAD_S = 4;
const GAP_S = 3;
/** Seconds per beat of the songs (80 bpm). */
const SPB = 0.75;

/**
 * The spike's script. Single keys give each string's tuning, repeats give the hardest onset (same pitch, no
 * silence between), the joined scale gives overlap, and two songs give the real task.
 */
export function pianoPlan(): PianoStep[] {
  const out: PianoStep[] = [];
  let t = LEAD_S;
  const add = (section: string, midi: number, step: number, hold: number): void => {
    out.push({ section, t, hold, midi });
    t += step;
  };
  for (let m = 60; m <= 86; m++) add('Single keys', m, 2, 1.3);
  for (const [step, n] of [[1, 6], [0.5, 8]] as const) {
    for (const m of [60, 67, 72, 79]) {
      t += GAP_S - step;
      for (let i = 0; i < n; i++) add(step === 1 ? 'Same key, slow' : 'Same key, fast', m, step, step * 0.7);
    }
  }
  t += GAP_S;
  for (const m of [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]) add('Scale, notes joined', m, SPB, SPB);
  for (const id of ['broder-jakob', 'blinka-lilla-stjarna']) {
    const song = LIBRARY.find((s) => s.id === id)!;
    t += GAP_S;
    for (const n of song.notes) add(song.title, n.midi, n.beats * SPB, n.beats * SPB * 0.95);
  }
  return out;
}

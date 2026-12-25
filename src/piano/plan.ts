import { LIBRARY } from '../library/songs';

/** One key to press: `t` and `hold` in seconds from the start of the recording. */
export type PianoStep = { section: string; t: number; hold: number; midi: number };

const LEAD_S = 3;
const GAP_S = 2;
/** Seconds per beat of the songs (80 bpm). */
const SPB = 0.75;

/**
 * The spike's script, second version (about 100 s). The white keys give the tuning, repeats give the hardest onset
 * (same pitch, no silence between), the joined scale gives overlap, and a song gives the real task.
 */
export function pianoPlan(): PianoStep[] {
  const out: PianoStep[] = [];
  let t = LEAD_S;
  const add = (section: string, midi: number, step: number, hold: number): void => {
    out.push({ section, t, hold, midi });
    t += step;
  };
  for (let m = 60; m <= 86; m++) if ([0, 2, 4, 5, 7, 9, 11].includes(m % 12)) add('White keys, one at a time', m, 1.5, 1);
  for (const [step, n] of [[1, 4], [0.5, 6]] as const) {
    for (const m of [60, 67, 76]) {
      t += GAP_S;
      for (let i = 0; i < n; i++) add(step === 1 ? 'Same key, slow' : 'Same key, fast', m, step, step * 0.7);
    }
  }
  t += GAP_S;
  for (const m of [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]) add('Scale, notes joined', m, SPB, SPB);
  const song = LIBRARY.find((s) => s.id === 'broder-jakob')!;
  t += GAP_S;
  for (const n of song.notes) add(song.title, n.midi, n.beats * SPB, n.beats * SPB * 0.95);
  return out;
}

/**
 * Where the player's "middle C" is. An old piano can be up to two semitones flat, and that is tuning.
 * A whole octave off is the wrong key, never tuning, so the two are kept apart.
 */
export function octaveCheck(midi: number): 'ok' | 'low' | 'high' | 'other' {
  const near = (m: number): boolean => Math.abs(midi - m) <= 2;
  return near(60) ? 'ok' : near(48) || near(36) ? 'low' : near(72) || near(84) ? 'high' : 'other';
}

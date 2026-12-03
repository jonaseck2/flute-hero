import type { AnalysedFrame } from './analyse';
import { dipLevel } from './pitch';

/** A level dip this deep (dB below the reference) in the lookback window means the note was tongued. */
export const SLUR_DIP_DB = 6;
/** Frames this long before the onset are searched for the dip. */
export const SLUR_LOOKBACK_MS = 60;
/** The reference level is the loudest frame from this long before the onset to the end of the attack. */
export const SLUR_REF_MS = 150;
/** Attack window after the onset. */
export const SLUR_ATTACK_MS = 50;
/** Mean clarity over the attack window at or above which the attack is a clean change of pitch. */
export const SLUR_MIN_ATTACK = 0.7;

/**
 * Whether the pitch-change onset at `frames[onsetIdx]` was slurred or tongued. Slurred: no frame in the 60 ms before
 * the onset sits 6 dB or more below the loudest frame of the window (150 ms before to the end of the attack), and the
 * attack (first 50 ms, a frame not at the new pitch counts 0) has mean clarity of at least 0.70.
 * Masked frames (drum windows) carry no player level: they are skipped, never a dip.
 * Call it only for an onset that follows another note. Repeats and onsets from silence are not classified.
 */
export function articulationAt(frames: AnalysedFrame[], onsetIdx: number): 'tongued' | 'slurred' {
  const on = frames[onsetIdx];
  if (!on) return 'tongued';
  const t0 = on.t;
  const eps = 1e-9;
  const live = frames.filter((f) => !f.masked);
  const ref = Math.max(...live.filter((f) => f.t >= t0 - SLUR_REF_MS / 1000 - eps && f.t < t0 + SLUR_ATTACK_MS / 1000 - eps).map((f) => f.db));
  const dip = live.some((f) => f.t >= t0 - SLUR_LOOKBACK_MS / 1000 - eps && f.t < t0 - eps && dipLevel(f) <= ref - SLUR_DIP_DB + eps);
  if (dip) return 'tongued';
  const attack = live.filter((f) => f.t >= t0 - eps && f.t < t0 + SLUR_ATTACK_MS / 1000 - eps);
  const clarity = attack.reduce((a, f) => a + (f.midi === on.midi ? f.clarity : 0), 0) / (attack.length || 1);
  return clarity >= SLUR_MIN_ATTACK ? 'slurred' : 'tongued';
}

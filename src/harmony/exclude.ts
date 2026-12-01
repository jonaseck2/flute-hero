// What the microphone must ignore while the app plays the melody through the phone speaker.
import type { Exclude } from '../audio/analyse';
import type { Song } from '../song/types';

/** Where a half-window of the 2048-sample analyser puts the audible instant, in seconds (about 1024 samples at 48 kHz). */
export const CENTRE_S = 1024 / 48000;
/** Extra look-back past the stored latency: a stale or zero latency still excludes the melody note that is late. */
export const EXCLUDE_BACK_S = 0.25;

/** Seconds a note counts as sounding: 90 % of its length, at least 80 ms. */
const sounds = (beats: number, bps: number): number => Math.max(0.08, (beats / bps) * 0.9);

/**
 * The exclusion for the frame at clock time `t`. `t0` is the clock time of beat 0, `bps` beats per second, `latencyS` the
 * stored latency. Every melody pitch that sounds anywhere in [t - CENTRE_S - latencyS - EXCLUDE_BACK_S, t - CENTRE_S] is
 * excluded. `own` (the part the player reads from the lanes, written pitch) sets `expect` at the player's time
 * t - CENTRE_S - latencyS, the same time the scoring uses. Undefined when no melody note is in the window.
 */
export function melodyExclude(melody: Song, own: Song | null, t: number, t0: number, bps: number, latencyS: number): Exclude | undefined {
  const hi = t - CENTRE_S - t0;
  const lo = hi - latencyS - EXCLUDE_BACK_S;
  const midi = [...new Set(melody.notes.filter((n) => n.beat / bps <= hi && n.beat / bps + sounds(n.beats, bps) >= lo).map((n) => n.midi))];
  if (midi.length === 0) return undefined;
  const at = hi - latencyS;
  const mine = own?.notes.find((n) => at >= n.beat / bps && at < n.beat / bps + sounds(n.beats, bps));
  return { midi, cents: 50, expect: mine?.midi };
}

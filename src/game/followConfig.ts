/**
 * Constants of the Play-along song clock. Tuned against tests/loop/follow.loop.test.ts (printed table).
 * Values tried are recorded at the bottom.
 */
/** Share of the relative tempo error removed per judged note (the plan's 0.35). */
export const RATE_GAIN = 0.35;
/** Largest rate change per note, as a fraction of the current rate. */
export const STEP_CAP = 0.08;
/** The rate, as a factor of the song's bpm. */
export const RATE_MIN = 0.5;
export const RATE_MAX = 1.5;
/** Share of the phase error (onset − expected) removed at a matched onset. */
export const PHASE_GAIN = 0.7;
/** A pitch match counts when the onset lies this many beats before / after the expected note. */
/** 3, not 1.5 (2026-12-01): a 100 % player against a 70 % start ran > 1.5 beats ahead and the clock
 * stopped following at 64 % (e2e follow.spec). Matching also looks 3 notes ahead, not 1. */
export const MATCH_EARLY_BEATS = 3;
export const MATCH_LATE_BEATS = 1;
/** A note the clock has passed by more than this many nominal song seconds is skipped. */
export const SKIP_S = 0.6;

/*
 * Values tried (tests/loop/follow.loop.test.ts: 3 songs x {0.55, 1.3, 1.45, drift 1.0}, start 0.7, 40 notes,
 * jitter 25 ms, 48 kHz; "worst" = largest instantaneous rate error after note 8, 12 for 1.45; stars = fewest of the 12 runs).
 *   RATE_GAIN 0.35, PHASE_GAIN 0.5: worst 10.1 % (skye drift), 2 stars on all 1.3 / 1.45 runs of jingle-bells and skye (firstTry 34-35/40).
 *   RATE_GAIN 0.25, PHASE_GAIN 0.5: worst  9.0 %, same 2-star runs.
 *   RATE_GAIN 0.35, PHASE_GAIN 0.7: worst  7.9 %, 3 stars everywhere, firstTry >= 38/40.   <- chosen
 *   RATE_GAIN 0.25, PHASE_GAIN 0.7: worst  8.4 %, 3 stars everywhere.
 *   RATE_GAIN 0.20, PHASE_GAIN 0.6: worst  8.9 %, 3 stars everywhere, skye 1.45 firstTry 36/40.
 * The mean rate error after note 8 stays under 1.1 % in every row. Per-note jitter moves the rate by up to 8 %
 * peak-to-peak, which is why the loop test asserts mean <= 5 % and worst <= 10 %.
 */

/**
 * The tempo a run is recorded at. A followed run counts at the average followed tempo (paceSum / paceN),
 * otherwise at the nominal tempo. A run below the level tempo then does not count for mastery (progress.ts counts()).
 */
export function runTempo(nominal: number, followed: boolean, paceSum: number, paceN: number): number {
  return followed && paceN > 0 ? paceSum / paceN : nominal;
}

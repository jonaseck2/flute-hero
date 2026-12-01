/** Length in ms of the window after each drum hit during which the pitch tracker ignores input. Start value, set from the gap table. */
export const DRUM_MASK_MS = 30;
/** Peak gain of each voice in a hit, against a voice buffer normalised to peak 1. */
export const DRUM_GAIN = { tap: 0.35, accent: 0.7, rim: 0.5, bass: 0.8 } as const;
/** A roll stroke sits 12 dB below a tap. */
export const ROLL_DB = -12;
/** Strokes in a roll. They share the last beat before a phrase start, so the rate is ROLL_STROKES per beat. */
export const ROLL_STROKES = 5;
/** Delay of the second snare in a flam, in ms. */
export const FLAM_MS = 10;
/**
 * Highest value the drumVolume setting can reach. Volume 1 puts an accent at +8.1 dB against the recorder's sustained RMS
 * with no speaker loss. The gap test passes at -10 dB at every delay and fails at -6 dB with 80 ms (13 missed), so the cap
 * is 10 ** ((-10 - 8.1) / 20) = 0.125, assuming 0 dB speaker-to-mic loss.
 */
export const DRUM_VOLUME_CAP = 0.125;
/** Bars per phrase. */
export const PHRASE_BARS = 4;
/** True when no tested level passes the gap test, so the drums need headphones. The -10 dB level passes, so false. */
export const HEADPHONES_REQUIRED = false;

/** True when a run plays drums that the mic can hear: the feature is on, the volume is above 0, and headphones are not required. */
export function drumsAudible(featureOn: boolean, volume: number, headphones: boolean): boolean {
  return featureOn && volume > 0 && (!HEADPHONES_REQUIRED || headphones);
}

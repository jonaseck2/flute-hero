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
/** Highest value the drumVolume setting can reach. Lowered if the closed-loop gap test fails at a level. */
export const DRUM_VOLUME_CAP = 1;
/** Bars per phrase. */
export const PHRASE_BARS = 4;

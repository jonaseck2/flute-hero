// Second harmony with the phone speaker: the melody comes out of the phone and the microphone hears it
// next to the player. Table from tests/loop/harmony.speaker.loop.test.ts.
/** Loudest melody level (dB against the player) with 0 missed and 0 wrong at every delay, or null = headphones only. */
export const SPEAKER_MELODY_DB: number | null = -20;
/** Speaker-to-microphone delays the gap table covers. */
export const SPEAKER_DELAYS_MS = [0, 40, 80];
/** Levels tried (dB against the player). */
export const SPEAKER_LEVELS_DB = [-20, -10, -6, 0];
/**
 * Tried (4 songs x 24 notes, missed/wrong summed over delays 0/40/80 ms), 2026-12-01:
 * -20 dB 0/0 pass. -10 dB 37/1 (extra onsets 9/11/82). -6 dB 246/12. 0 dB 218/19.
 * Exclusion window is the note heard at the microphone (true delay known). The bar was not changed.
 */

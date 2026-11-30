/**
 * Clean-tone cut-offs. Every tone and weakness decision reads them from here.
 *
 * Cut-offs measured on synthetic audio only (virtual player, 2026-12-01); retune on real recorder recordings.
 * Retune softStart (attack) and cover (clarity) first: they have the smallest margin to a real recorder.
 *
 * Set from measurements, 2026-12-01: virtual player -> runOffline (analyseFrame) -> NoteTracker ->
 * toneOf, 3 songs (ba-ba-vita-lamm, jingle-bells, nu-tandas-tusen-juleljus), 129 notes, frame phase 0.
 * Source: the `tone sweep` test in tests/game/tone.test.ts prints this table.
 *
 * | imperfection     | level | metric min / mean / max     | unclean |
 * |------------------|-------|-----------------------------|---------|
 * | clean            | -     | cents 0.09 / 0.24 / 0.45    | 0 %     |
 * | centsOffset      | 20    | cents 20.07 / 20.31 / 20.66 | 0 %     |
 * | centsOffset      | 25    | cents 25.05 / 25.33 / 25.60 | 100 %   |
 * | centsOffset      | 40    | cents 40.12 / 40.25 / 40.51 | 100 %   |
 * | clean            | -     | wobble 0.002 / 0.006 / 0.012 | 0 %    |
 * | wobbleCents      | 15    | wobble 9.44 / 9.96 / 10.33  | 0 %     |
 * | wobbleCents      | 20    | wobble 12.64 / 13.29 / 13.78 | 100 %  |
 * | clean            | -     | clarity 0.997 / 0.999 / 1.000 | 0 %   |
 * | breathNoise      | 0.2   | clarity 0.956 / 0.960 / 0.964 | 0 %   |
 * | breathNoise      | 0.25  | clarity 0.935 / 0.940 / 0.945 | 0 %   |  (cut-off 0.93: below its min)
 * | breathNoise      | 0.3   | clarity 0.910 / - / 0.923 | 100 % |
 * | breathNoise      | 0.35  | clarity 0.886 / 0.892 / 0.899 | 100 % |
 * | breathNoise      | >=0.4 | YIN finds no pitch: no note at all | - |
 * | clean            | -     | attack 0.639 / 0.908 / 0.996 | 0 %    |  (gap 15 ms, 3 songs, phase 0)
 * | attackNoise      | 0.25  | attack 0.309 / 0.846 / 0.951 | 0 %    |
 * | attackNoise      | 0.5   | attack 0.000 / 0.254 / 0.986 | 67 %   |
 * | attackNoise      | 1     | attack 0.000 / 0.017 / 0.968 | 98 %   |
 * | squeakAt         | 45 notes | 45 flagged, 0 on clean    | 35 %    |
 *
 * Clean library, 24 songs x frame phases 0/200/400/600 (5964 notes): 0 unclean. Minimum clarity 0.997,
 * minimum attack 0.329, maximum wobble 0.25, maximum |cents| 0.53 (LOOP_SWEEP=1 test).
 *
 * Fix round 1 (3 songs x frame phases 0/200/400/600, 516 notes per row, gap = silent ms between different notes):
 *
 * | render           | gap 15              | gap 30        | gap 45        | gap 60        |
 * |------------------|---------------------|---------------|---------------|---------------|
 * | clean attack min | 0.331               | 0.652         | 0.652         | 0.652         |
 * | clean clarity min| 0.997               | 0.997         | 0.997         | 0.997         |
 * | breath 0.2 clarity min | 0.956         | 0.956         | 0.957         | 0.957         |
 * | breath 0.3 clarity max | 0.923         | 0.922         | 0.922         | 0.922         |
 * | attackNoise 1 attack: median 0, 6 % of notes 0.9+ (hiss missed) at every gap                |
 *
 * Cut-offs: attack 0.20 (0.131 below the lowest clean value 0.331), clarity 0.93 (0.026 below the
 * clean / breathNoise 0.2 minimum 0.956). breathNoise 0.3 (max 0.923) stays caught, 0.25 (min 0.935) does not.
 * A squeak needs 2 frames at +12 (synthetic squeaks give about 5). A tip needs 15 % of the notes.
 *
 * Changed from the plan's guesses: clarity 0.85 -> 0.93 and attack 0.70 -> 0.20.
 * - YIN accepts a dip only below its threshold 0.12, so a pitched frame always has clarity > 0.88.
 *   0.85 could never fire.
 * - A frame without the held pitch counts 0 in the attack (a hissy start gives YIN no pitch). On clean
 *   notes 1 to 2 of the 3 attack frames can still be transition frames when the gap is 15 ms.
 *   0.20 fires only when about no frame of the first 50 ms is at the held pitch.
 */
export const TONE = {
  /** |mean cents| at or below this is in tune. */
  cents: 25,
  /** Pitch standard deviation (cents) at or below this is steady. */
  wobble: 12,
  /** Mean YIN clarity of the held note at or above this is a clear tone. */
  clarity: 0.93,
  /** Mean clarity over the first 50 ms (frames off the held pitch count 0) at or above this is a clean attack. */
  attack: 0.2,
} as const;

/** Length of the attack, from the first frame above the silence gate. */
export const ATTACK_MS = 50;
/** Frames this close to the end of the held pitch are left out of cents, wobble and clarity. */
export const END_TRIM_MS = 50;

/** Frames one octave above the held pitch that make a squeak. */
export const MIN_SQUEAK_FRAMES = 2;
/** A tip shows only when its problem affects at least this share of the run's notes. */
export const MIN_TIP_SHARE = 0.15;

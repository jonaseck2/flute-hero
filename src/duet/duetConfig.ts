// Duet judge thresholds and the verdict of the synthetic gap table (tests/loop/duet.loop.test.ts).
export const FRAME_N = 4096; // samples per judged buffer (one animation frame, hop 800 at 48 kHz)
export const ONSET_N = 1024; // newest samples for the narrowband onset envelope
export const WINDOW_CLOSE_S = 0.4; // a note's verdict is final this long after its start
export const HARM_W = [1, 0.5, 0.25]; // harmonic-sum salience weights (h1, h2, h3)
export const PRESENT_DB = -20; // present when salience >= the loudest expected note in the frame, minus this
export const ABS_FLOOR = 0.006; // ...and never below this absolute salience
export const DETUNE_CENTS = [-16, -8, 0, 8, 16]; // f0 candidates around the score pitch (players are a few cents off)
export const SOUND_RMS = 0.002; // level gate: below this RMS in the window nothing is playing (missed, not wrong)

/** Highest Duet part count that meets the spec bar (the largest n in 2..4 where every k <= n passes). 0 = no Duet. */
export const DUET_MAX_PARTS = 4;

// Thresholds tried (gap table, bar: non-collision hits >= 95 %, 0 correct notes judged wrong, gaps 0..-12 dB):
// 1. Goertzel at the exact score f0, PRESENT_DB -20, ABS_FLOOR 0.006, SOUND_RMS 0.002: all rows pass except
//    4 parts, gap -12, quiet part 1 (a soprano on MIDI 98): 99.4 % non-collision hits, 1 correct note judged
//    wrong. Cause: +-10 cents at 2.6 kHz is 15 Hz, 1.3 bins, so the Hann response drops about 9 dB.
// 2. Best of DETUNE_CENTS = [-16, -8, 0, 8, 16] around the f0 (same thresholds): every row at gaps 0, -6, -12
//    passes (100 % non-collision hits, 0 correct notes judged wrong), 2, 3 and 4 parts. Gap -20 does not pass
//    for any part count (2 parts: 54-100 %, 3 parts: 71-99 %, 4 parts: 79-96 %, up to 39 correct notes judged
//    wrong). The bar stops at -12 dB, so -20 only marks the limit.
// Not tried: PRESENT_DB below -20 or a lower ABS_FLOOR (would raise the wrong-note flag rate, now 73-85 %).

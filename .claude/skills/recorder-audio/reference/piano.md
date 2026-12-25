# Piano through the microphone (2026-12-25)

The parent wants a piano version. Target: old, untuned acoustic pianos in Swedish homes, usually unused. Microphone only, no MIDI assumed.
Decided by the parent: same app, piano beside the recorders, one finger at a time.

**In the app:** `src/audio/strike.ts` (strike level), `src/audio/pianoTracker.ts` (`createTracker(inst)`: use it, never `new NoteTracker`, where a piano can reach), `src/piano/tune.ts` (four keys give one offset), `tunedPiano(cents)` in `src/song/instruments.ts` (the offset is a fractional `writtenOffset`, so detection and Listen both follow the piano).

- **First real take (parent's piano, 64 s, 27 chromatic keys, played C3-D5 by mistake).** Tuning: mean 43 cents flat, standard deviation 5, range -36 to -53 (22 keys measured). One global offset covers this piano. At -43 cents, plain rounding is 7 cents from the wrong semitone.
- **Current detector on it** (YIN 2048, threshold 0.12, fmin 120): 23 of 27 keys without calibration, 24-25 with it (a different frame alignment changes the count). Threshold 0.2 with calibration: 27 of 27, more extra onsets.
- **Second take (101 s, right octave, voices in the background).** Median again 43 cents flat. White keys, repeats, scale, Broder Jakob.
- **Extra onsets, solved in the spike by a strike gate.** `NoteTracker` reads level dips as repeats, and ringing strings plus background voices cause many. Rule: a new pitch counts as today, the same pitch again counts only with a hammer strike near it (-0.25 to +0.12 s). Strike = mean positive rise in dB over 24 log bands, 150-8000 Hz, window 1024, hop 240, against the maximum 3-5 hops back, threshold 4.
- **Numbers over both takes (96 scripted notes, order-matched):** today 86 found, 61 extra. Strike gate 81 found, 17 extra. Strikes alone 75 found, 8 extra. The player skipped or missed some scripted notes, so "found" is a lower bound and some extras are real wrong keys.
- **Quick repeats:** a repeat within about 0.25 s has no level dip, so a strike of 8 dB or more on a key that keeps ringing counts too. On synthetic songs this took missed notes from 40 to 1 of 146. The real takes hold no repeats that quick, so it is unproven on a real piano. It adds 1 onset to the two takes.
- **App code on the real takes:** 81 of 92 found, 17 extra (plain tracker 84 and 63). Rerun: `PIANO_TAKES=<folder> npx vitest run tests/loop/pianoTakes.test.ts` (take1.wav, take2.wav, kept by the parent).
- **Limits:** one piano, one phone, rule tuned and scored on the same recordings. Chords and pedal are not covered. Both takes hold short digital dropouts that look like strikes.
- **Rejected:** a rise in high frequencies alone (second difference) does not separate real presses.
- **An octave off is the player's hand, never tuning (parent's ruling).** Calibration must not absorb it. `octaveCheck` in `src/piano/plan.ts`: within 2 semitones of the asked C is tuning, near another C is the wrong key, and the player is told.
- Recordings stay out of the repo.

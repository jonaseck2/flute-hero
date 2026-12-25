# Piano through the microphone (spike, 2026-12-25)

The parent wants a piano version. Target: old, untuned acoustic pianos in Swedish homes, usually unused. Microphone only, no MIDI assumed.
Recommendation given: same app, one-hand melody first. The parent has not confirmed the scope yet.

- **First real take (parent's piano, 64 s, 27 chromatic keys, played C3-D5 by mistake).** Tuning: mean 43 cents flat, standard deviation 5, range -36 to -53 (22 keys measured). One global offset covers this piano. At -43 cents, plain rounding is 7 cents from the wrong semitone.
- **Current detector on it** (YIN 2048, threshold 0.12, fmin 120): 23 of 27 keys without calibration, 24-25 with it (a different frame alignment changes the count). Threshold 0.2 with calibration: 27 of 27, more extra onsets.
- **Second take (101 s, right octave, voices in the background).** Median again 43 cents flat. White keys, repeats, scale, Broder Jakob.
- **Extra onsets, solved in the spike by a strike gate.** `NoteTracker` reads level dips as repeats, and ringing strings plus background voices cause many. Rule: a new pitch counts as today, the same pitch again counts only with a hammer strike near it (-0.25 to +0.12 s). Strike = mean positive rise in dB over 24 log bands, 150-8000 Hz, window 1024, hop 240, against the maximum 3-5 hops back, threshold 4.
- **Numbers over both takes (96 scripted notes, order-matched):** today 86 found, 61 extra. Strike gate 81 found, 17 extra. Strikes alone 75 found, 8 extra. The player skipped or missed some scripted notes, so "found" is a lower bound and some extras are real wrong keys.
- **Limits:** one piano, one phone, rule tuned and scored on the same recordings, offline in Python plus the app's tracker. Not yet in the app. Fast repeats, chords and pedal are not covered. Both takes hold short digital dropouts that look like strikes.
- **Rejected:** a rise in high frequencies alone (second difference) does not separate real presses.
- **An octave off is the player's hand, never tuning (parent's ruling).** Calibration must not absorb it. `octaveCheck` in `src/piano/plan.ts`: within 2 semitones of the asked C is tuning, near another C is the wrong key, and the player is told.
- Recordings stay out of the repo.

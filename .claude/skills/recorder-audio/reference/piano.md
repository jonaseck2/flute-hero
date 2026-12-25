# Piano through the microphone (spike, 2026-12-25)

The parent wants a piano version. Target: old, untuned acoustic pianos in Swedish homes, usually unused. Microphone only, no MIDI assumed.
Recommendation given: same app, one-hand melody first. The parent has not confirmed the scope yet.

- **First real take (parent's piano, 64 s, 27 chromatic keys, played C3-D5 by mistake).** Tuning: mean 43 cents flat, standard deviation 5, range -36 to -53 (22 keys measured). One global offset covers this piano. At -43 cents, plain rounding is 7 cents from the wrong semitone.
- **Current detector on it** (YIN 2048, threshold 0.12, fmin 120): 23 of 27 keys without calibration, 24-25 with it (a different frame alignment changes the count). Threshold 0.2 with calibration: 27 of 27, more extra onsets.
- **Extra onsets are the open problem:** 17 same-pitch "repeats" in 58 s where the script had one press per key. Probably beating strings read as a level dip and rise. A high-frequency rise test (second difference, 10 ms blocks) did not separate them from real presses.
- **An octave off is the player's hand, never tuning (parent's ruling).** Calibration must not absorb it. `octaveCheck` in `src/piano/plan.ts`: within 2 semitones of the asked C is tuning, near another C is the wrong key, and the player is told.
- **Not measured yet:** the songs' octave (C4-D6), repeated keys, joined notes, a song. `piano-test.html` records them. The WAV starts at script time 0. Files named `piano2-` follow the current `pianoPlan()`; the first take used an older script.
- Recordings stay out of the repo.

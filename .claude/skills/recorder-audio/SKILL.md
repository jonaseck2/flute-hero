---
name: recorder-audio
description: Use when touching pitch detection, microphone settings, recorder octave or audio test fixtures
---

# Recorder audio facts

Design-driving facts for Flute Hero pitch detection. They outlive the plan that found them.

- **Detector.** YIN in `src/audio/yin.ts`. Threshold 0.12, fmin 400 Hz, fmax 2600 Hz, 2048-sample buffer from an `AnalyserNode`. Silence gate: `levelDb(buf, sampleRate) >= SILENCE_DB`, `SILENCE_DB = -45`, RMS over the last 10 ms (`levelDb` in `src/audio/pitch.ts`). `src/audio/mic.ts` and `src/pitch-test.ts` both use it.
- **Frame level.** Onset and dip detection use `levelDb` over the last 10 ms. YIN uses the full 2048-sample buffer. A 43 ms level window smeared 25 ms tongued-repeat dips below the 6 dB rule (found by e2e, 2026-11-30).
- **Microphone.** `getUserMedia` with `echoCancellation`, `noiseSuppression` and `autoGainControl` all `false`. The defaults distort a recorder tone.
- **Octave.** Soprano recorder: written note = sounding note − 12 semitones. `freqToWritten` subtracts 12 after rounding to the nearest semitone.
- **Spike result.** 95–100% detected while sounding, on a Mac, 2026-11-30. YIN alone is enough.
- **Rejected: approach C (CREPE, an ML pitch model).** The spike result removes the need, and a model adds load time and size on a phone. Revisit if any device drops below 90%.
- **Target device.** Android Chrome, one phone per child. The real-phone check (play G, A, B, a scale and one song on the pitch test page) is still open. Record the phone model and result here.
- **Polyphony spike tooling.** `poly-test.html` records takes. `src/poly/verify.ts` checks them against the score, and `npm run poly:verify -- <dir>` prints pass/fail. Runbook: `docs/runbooks/poly-test.md`. Two verifier facts found on synthetic duets (2026-11-30). A harmonic-sum salience credits an absent note an octave below a sounding one, so the h1 amplitude must clear its own threshold. A partner note within ±94 Hz (1024-sample main lobe) hides a narrowband onset, so those onsets are skipped, not measured.
- **Test fixtures.** `tests/helpers/tone.ts` synthesises tones with harmonics and noise. YIN tests cover sounding MIDI 72–98 within ±10 cents.
- **Sheet photos.** Task 5 states that the sheet photos are not committed to the repository.

## Judging notes (learning levels, 2026-11-30)

- **Windows.** The Play-along hit window is ±250 ms on every level. Perfect is ±150/100/60 ms (Easy/Medium/Hard). Great is ≤ min(2 × Perfect, 200 ms). Good is ≤ 250 ms. Close is the right pitch 250–400 ms **late** (signed, never early), or a neighbour 1–2 semitones within 250 ms. A neighbour Close does not resolve the note. A note is swept at +400 ms.
- **Precedence.** An onset goes to the earliest unresolved note of that pitch inside its window. This keeps a late first note from stealing a repeated note's slot. A re-onset within 0.25 s of a hit on the same pitch is ignored.
- **Latency.** Per-device `settings.latencyMs` (±150) is subtracted inside `PlayAlong` only, never twice. After each run it moves halfway to the median raw Δt of Perfect/Great/Good hits; Close samples are excluded.
- **Fingering.** Baroque soprano table in `src/song/fingering.ts`. 26/27 entries match the Dolmetsch chart. G♯4 follows the children's teacher (hole 6 fully closed, the chart half-closes it); confirm with the kids.
- **e2e fake microphone.** Chromium `--use-file-for-fake-audio-capture=<wav>` loops the WAV. Use 1.5 s of leading silence and enough trailing silence. `vite preview` serves `dist`, so always run the full `npm run gate` (it rebuilds) rather than `npm run e2e` alone. Tongued-repeat dips in the WAV are 25 ms at −10 dB.
- **Closed loop.** See `.claude/rules/closed-loop.md`. Render imperfect performances and measure the detection gap; don't assume it.
- **Closed-loop harness.** `src/audio/analyseFrame` is the one per-frame analysis; `mic.ts` and `tests/helpers/offline.ts` (`runOffline`, hop 800 = 60 fps at 48 kHz) both call it. `tests/helpers/virtualPlayer.ts` (`renderPerformance`) renders performances and also writes the e2e WAV. `tests/loop/closedLoop.test.ts` prints the gap table; `LOOP_SWEEP=1` adds four frame phases.
- **Measured detector gaps (2026-12-01, clean render, 24 songs × 4 frame phases, 5964 notes).** 0 missed, 0 extra, all tongued repeats detected (`clean library sweep` tests; 4 phases need `LOOP_SWEEP=1`, about 40 s). Onset lag p50 26 ms, p95 38 ms, max 42 ms. Songs at 80/90/100 bpm stay within 30 ms at phase 0 only because their note starts align with the 800-sample grid. `jitterMs 40` gives 0 extra, 0 missed.
- **Tracker repeat rule.** A dip-and-rise only arms a pending repeat. It fires, backdated to the rise, after the same pitch holds 80 ms. A new pitch that becomes stable first drops it. Before 2026-12-01 the repeat fired at once, and the 15 ms gap before a different note gave 283 extra onsets of the previous pitch (4.7 %): the 2048-sample YIN window still read the old note on the first frame after the gap. Cost: a repeat event now arrives 80 ms after the rise, as a pitch-change onset does.
- **Tone measurement (2026-12-01).** `NoteTracker.heldFrames()` gives the current note's frames with clarity. `endedFrames()` gives the note the last `push()` ended, without its trailing gap frames. A note's frames start up to 150 ms before its onset, after the last frame at the previous pitch, so a squeak (+12 for 80 ms, never an onset) belongs to the note it precedes. `src/game/tone.ts` `toneOf` drops the last 50 ms at the held pitch from cents, wobble and clarity, because the 2048-sample window there overlaps the gap. Without that trim, 64 of 5964 clean library notes read as unclean (wobble up to 21.4). The cut-offs and the measured sweep table are in `src/game/toneConfig.ts`. The `tone sweep` test prints the table.
- **Tone limits of the detector.** YIN accepts a pitch only when its dip is below 0.12, so any pitched frame has clarity > 0.88. The plan's clarity cut-off 0.85 could never fire. The cut-off is 0.95. From breathNoise 0.4 up, YIN finds no pitch and the note is not detected at all, so it is scored as a miss and gets no tone sample. A hissy attack gives no pitch for its first frames, so attack counts unpitched frames as 0. Clean notes still reach 0.329 (two transition frames), so the attack cut-off is 0.30, not 0.70. It fires only when no frame of the first 50 ms is at the held pitch: 98 % of notes at attackNoise 1, 0 % at 0.25. Real recorders and phone microphones are not measured. The cut-offs are synthetic-only until checked on a real device.

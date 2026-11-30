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

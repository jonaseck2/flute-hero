# Polyphonic detection research for Flute Hero

Date: 2026-11-30. Question: how can one phone microphone judge a recorder player while (A) the phone speaker plays a generated band, or (B) two players share the phone? Current pipeline: YIN on a 2048-sample `AnalyserNode` buffer at 48 kHz, 400–2600 Hz, −45 dBFS gate over 10 ms, browser processing off (`src/audio/mic.ts`, `src/audio/yin.ts`, `.claude/skills/recorder-audio/SKILL.md`).

**[src]** = stated in the linked source. **[derived]** = arithmetic or reasoning here, checked by the spike.

## 1. Verification against a known score vs blind estimation

**Blind multi-f0 is weak.** Klapuri's harmonic-sum salience weights the partial amplitudes of each f0 candidate after spectral whitening. It was evaluated with 46 ms and 93 ms frames, a 3 % correctness tolerance, and error rates that rise with polyphony [src: [Klapuri, ISMIR 2006](https://archives.ismir.net/ismir2006/paper/000125.pdf)]. On the Bach10 four-part recordings, frame-level multi-f0 accuracy was 59.7 % for Klapuri06 and 68.9 % for Duan–Pardo–Zhang. The authors name octaves as the most frequent error and state that octave-related pitches degrade their method [src: [Duan, Pardo, Zhang, TASLP 2010](https://labsites.rochester.edu/air/publications/DuanPardoZhang_MF0E_TASLP10.pdf)].

**Score-informed methods ask a narrower question.** Benetos, Klapuri and Dixon align a reference score to a student's recording, transcribe with NMF and compare against the score for piano tutoring [src: [EUSIPCO 2012](https://openaccess.city.ac.uk/id/eprint/2094/1/1569573877.pdf)]. Ewert and Müller constrain NMF templates and activations with score notes and a tolerance window [src: [ICASSP 2012](https://www.audiolabs-erlangen.com/resources/aps-w23/papers/2012_EwertMueller_ScoreConstrainedNMF_ICASSP.pdf), [Dagstuhl overview](https://www.audiolabs-erlangen.com/content/05_fau/professor/00_mueller/03_publications/2012_EwertMueller_ScoreInformedSourceSeperation_DagstuhlFU.pdf)]. Soundprism does online score following with a particle filter, then pitch-informed separation, and handles only harmonic sources [src: [Duan & Pardo, JSTSP 2011](https://labsites.rochester.edu/air/publications/DuanPardo_Soundprism_JSTSP11.pdf)]. Score following (Dannenberg and Vercoe, 1984, later IRCAM's Antescofo) tracks an unknown score position [src: [Wikipedia](https://en.wikipedia.org/wiki/Score_following)].

The game clock fixes the score position, so Flute Hero needs no score following. The task becomes a per-note test: is energy present at expected f0 X inside the timing window? I found no published accuracy for this test with 2–3 wind voices. The spike measures it.

**Frame sizes [derived].** One semitone is 15.6 Hz at 262 Hz (tenor C4), 20.8 Hz at 349 Hz (alto F4) and 31.1 Hz at 523 Hz (soprano C5). A Hann window's main lobe spans ±2 bins:

| Window @ 48 kHz | Duration | Bin | Hann main lobe ±  | Resolves a semitone from |
|---|---|---|---|---|
| 2048 | 43 ms | 23.4 Hz | 47 Hz | ≈ 800 Hz |
| 4096 | 85 ms | 11.7 Hz | 23 Hz | ≈ 400 Hz |
| 8192 | 171 ms | 5.9 Hz | 12 Hz | ≈ 200 Hz |

A 4096 window with a 512-sample hop (10.7 ms) covers the soprano and most alto notes. Seconds below 400 Hz need 8192 or must be treated as a collision. Onsets need a separate short envelope (section 4).

## 2. Near-sinusoidal instruments

A Navier–Stokes simulation of a soprano recorder at 525 Hz shows the first partial dominant and only small second-partial peaks in steady state [src: [NSF PAR](https://par.nsf.gov/servlets/purl/10385319)]. Real recorders also show "half-integer" partials at odd multiples of f0/2 [src: [Giordano & Saenger, JASA 2023](https://par.nsf.gov/servlets/purl/10477214)]. Alto recorder spectra resemble a closed pipe, with even harmonics suppressed [src: [arXiv physics/0008053](https://arxiv.org/pdf/physics/0008053)]. On the flute, upper harmonics grow with loudness [src: [UNSW](https://newt.phys.unsw.edu.au/jw/fluteacoustics.html)].

Consequences [derived]:

- Salience reduces to energy at f0. A harmonic sum adds little.
- Octave: the lower part's 2nd harmonic sits on the upper part's f0. A weak 2nd harmonic makes the upper note detectable if its f0 energy exceeds the lower part's calibrated h2/h1 ratio by a margin. Weak harmonics help here.
- Twelfth (3:1): the alto's odd 3rd harmonic is stronger than its 2nd, so this interval is ambiguous.
- Unison: two sources on one bin cannot be separated by pitch.
- Half-integer partials can put energy one octave below f0 and must not count as a lower-octave note.

## 3. Cancelling our own playback

**Browser AEC (`echoCancellation: true`).** The project already turned it off because it distorted sustained recorder tones (recorder-audio skill). A WebRTC thread reports a held 7-second note losing loudness, attributed to noise suppression [src: [discuss-webrtc](https://groups.google.com/g/discuss-webrtc/c/PDZYMzAI-_Y)]. Chrome disables hardware noise suppression when echo cancellation is on, and uses hardware AEC where present [src: [Chrome blog](https://developer.chrome.com/blog/disabling-hardware-noise-suppression/), [Chrome blog](https://developer.chrome.com/blog/more-native-echo-cancellation/)]. A Mozilla engineer calls the libwebrtc software AEC "pretty terrible on Android" because microphone and speaker are close [src: [Bugzilla 1839885](https://bugzilla.mozilla.org/show_bug.cgi?id=1839885)].

**Own adaptive filter in an AudioWorklet.** Correlated reference signals make LMS and NLMS converge slowly [src: [Virginia Tech, NLMS-OCF ch. 7](https://vtechworks.lib.vt.edu/server/api/core/bitstreams/ab1b73c0-e89f-4dbe-8af7-116ed8223ee0/content)]. Music is such a signal [derived]. Loudspeaker, amplifier and housing nonlinearities disturb fast-converging filters, and the nonlinear fixes converge slowly [src: [EURECOM](https://eurecom.fr/publication/3053/download/mm-publi-3053.pdf)]. A WebAssembly port of WebRTC AEC3 exists [src: [webrtcaec3.js](https://npmjs.com/package/@ennuicastr/webrtcaec3.js)]. Android latency: popular phones averaged 39 ms round trip in January 2021 [src: [Android Developers Blog](https://android-developers.googleblog.com/2021/03/an-update-on-androids-audio-latency.html)]. `AudioContext.outputLatency` reached Chrome for Android only in version 155 and fluctuates [src: [caniuse](https://caniuse.com/mdn-api_audiocontext_outputlatency), [MDN](https://developer.mozilla.org/docs/Web/API/AudioPlaybackStats)]. A sample-accurate canceller on a phone speaker exceeds a 1-day spike.

**Magnitude masking [derived].** The game synthesises the band, so it knows every band partial's frequency and level at every moment. A short calibration chirp gives the delay (cross-correlation) and the speaker-to-mic gain per frequency band. At run time, the predicted band magnitude at each frequency is the maximum over ±50 ms around the calibrated delay. Player energy counts only where it exceeds that prediction by a margin. This tolerates latency jitter and phase errors that defeat NLMS. AGC is off, so the gain stays valid.

## 4. Two players on one microphone

Duan, Han and Pardo stream multi-pitch estimates into per-source trajectories by timbre clustering. They report that timbre alone is insufficient and add time–frequency constraints [src: [Duan PhD dissertation](https://labsites.rochester.edu/air/publications/Duan_PhD_Dissertation.pdf)]. Flute Hero can skip streaming. Swapped parts score full marks, so the test is set membership: are both expected f0s present?

Approach [derived]:

- **Pitch:** salience at each expected f0 from the 4096 frame, compared against a per-player template recorded in a 5-second calibration (each child plays one note alone). The template gives level and h2/h1, h3/h1 ratios.
- **Onset per part:** narrowband energy envelope around each expected f0 (1024-sample Goertzel, 21 ms). The current dip rule uses a wideband 10 ms level, which the other player's sustained note masks.
- **Distance:** Hann sidelobes are ≈ −31 dB. A player ≥ 20 dB quieter than the other is at risk. Calibration measures the gap and asks the quieter child to move closer.
- **Collisions:** unison, octave and twelfth, plus seconds below 400 Hz. Crossing parts are harmless under swap tolerance.
- **Transposition:** alto and tenor sound as written. The soprano's −12 rule in `freqToWritten` must become per-part.

**How commercial apps handle accompaniment.** Simply Piano recommends wired headphones so the mic does not pick up background music, and discourages Bluetooth for its delay [src: [Simply help](https://piano-help.hellosimply.com/en/articles/6210583-ways-to-improve-note-recognition-in-simply-piano-for-ios-acoustic-piano), [Simply help](https://piano-help.hellosimply.com/en/articles/3987010-bluetooth-headphones-and-bluetooth-midi)]. Yousician recommends headphones [src: [Yousician support](https://support.yousician.com/hc/en-us/articles/360000535945-How-to-set-up-for-singing)]. MatchMySound says backing tracks picked up by the mic affect the score [src: [getting-started PDF](https://go.truefire.com/hubfs/MMS%20Getting%20Started%20.pdf?hsLang=en)]. Rocksmith+ mobile listens through the phone microphone [src: [Ubisoft store](https://store.ubisoft.com/ca/rocksmith-plus)]. I found no app that scores two acoustic players on one microphone.

## 5. Recommendation

**A, band chimes in, ranked:**

1. Harmonizer rules plus score-informed verification. No band partial within ±100 cents of the player's expected f0 at any time. No unison or octave doubling of the melody. Bass and chords below 500 Hz, under the soprano's 523 Hz floor, with partials above 500 Hz rolled off ≥ 20 dB. Counter-melody at least a third away, 10 dB below the player at the mic, non-recorder timbre.
2. Add magnitude masking from the known band signal when a song needs band energy in the player's range.
3. Headphones mode (wired) as the fallback. Every surveyed app recommends it.
4. Reject browser AEC and a time-domain NLMS canceller for now (section 3).

**B, duet, ranked:**

1. Set-membership verification at expected f0s with per-player templates and narrowband onsets.
2. Duet arrangements that avoid unisons, octaves, twelfths and low seconds on scored notes.
3. Fallback: call-and-response arrangements where one part plays at a time, judged by YIN.

**Keep from YIN:** solo mode unchanged. YIN also names the wrong note when the expected f0 is absent and one source dominates. Keep the RMS gate, the processing-off constraints and the `NoteTracker` hold and dip logic, fed with per-part narrowband levels.

**Anti-goal rules.** A note is marked wrong only if (a) expected-f0 salience is below threshold for the whole window, (b) the level gate shows someone playing, and (c) no collision applies. In a collision or under doubt the note counts as hit. A miss from silence stays a miss.

**Expected accuracy [derived hypothesis]:** ≥ 95 % hit rate on non-collision notes, matching the solo spike. Collision notes are credited by rule.

**CPU [derived estimate]:** a 4096-point real FFT every 10.7 ms is ≈ 94 FFTs/s. Ten Goertzel filters over 1024 samples at the same rate cost ≈ 1 M multiply–adds/s. Current YIN at 60 frames/s costs ≈ 14 M operations/s (120 lags × 1928 samples). Verification should therefore cost less than today's YIN. `AnalyserNode` applies a Blackman window and smoothing (`smoothingTimeConstant` must be 0) [src: [Web Audio spec](https://webaudio.github.io/web-audio-api/#AnalyserNode)].

## 6. Spike (≤ 1 day)

**Build (4 h).**

- A `poly-test` page: plays the band from the existing synth, records raw mic audio to WAV through an AudioWorklet, and writes the band schedule and a 1-second calibration chirp's timestamps to JSON.
- An offline TypeScript verifier run by vitest on the WAVs: f0 salience, player templates, narrowband onsets, band masking, anti-goal rules. Offline iteration avoids repeated phone takes.
- A timing probe on Android: mean and p95 verifier time per frame in the browser.

**Record (2 h) on a Mac and one mid-range Android phone (record the model):**

| Take | Content |
|---|---|
| S1 | Soprano alone, 2 songs (baseline vs YIN) |
| S2 | Soprano + band at band/player levels −10, −3, 0 dB, rules on |
| S2x | Same song, rules off (unison and octave doublings) |
| S3 | `echoCancellation: true`, band at −3 dB |
| D1 | Soprano + alto scripted intervals: unison, m2, M2, m3, P4, P5, octave, twelfth, parts crossing |
| D2 | D1 with one player at 30 cm and the other at 1.5 m |
| W | 10 deliberate wrong notes per player (semitone and whole tone), solo, band and duet |

Players follow a click. Ground truth is the score. Disputed notes are checked by ear.

**Measure and pass/fail (2 h):**

| Metric | Pass |
|---|---|
| Hit rate, correct notes, non-collision, S1/S2/D1 | ≥ 95 % (S2 at 0 dB: ≥ 90 %) |
| Correct notes marked wrong, all takes incl. collisions | ≤ 1 % |
| Wrong notes flagged, non-collision | ≥ 70 % |
| Onset error vs click | median ≤ 30 ms, p95 ≤ 60 ms |
| Calibrated band delay, 3 runs | spread ≤ 10 ms |
| Verifier time per frame, Android | p95 ≤ 2 ms |

**Decisions.** A passes only at −10 dB: band volume is capped. A fails at −10 dB: band requires headphones. B fails D2: the move-closer prompt is added and retested. B fails D1 on non-collision intervals: duets ship as call-and-response. S2x minus S2 hit rate quantifies the harmonizer rules. S3 confirms or overturns the browser-AEC rejection.

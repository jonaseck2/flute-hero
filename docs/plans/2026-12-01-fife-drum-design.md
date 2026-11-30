# Fife & drum — design

Date: 2026-12-01. Concept approved by the parent ("military drums chime in — chills"). Depends on
drills-and-tone (`src/features.ts`).

## Intent

Optional field drums play through the phone speaker during Play along. They are synthesised from the
song's `timeSig` and `bpm` and follow the combo. A streak grows the corps. A miss takes it down one tier.

## Tiers

Tier = `Combo.multiplier`. `Combo.miss()` steps down one and stops at ×1, so the drums never go silent.

| Tier | Pattern |
|---|---|
| ×1 | One quiet tap on beat 1 |
| ×2 | March: right-left eighths with accents |
| ×3 | ×2 plus a soft roll into each phrase start |
| ×4 | ×3 plus a second snare (10 ms flam) and bass drum on strong beats |

Accents: 2/4 on 1 and 2, 4/4 on 1 and 3, 3/4 on 1, 6/8 on 1 and 4. `Note.beat` counts quarters in every
meter (Trä på nålen: 6/8 at 168), so an eighth is 0.5 beats. A phrase starts every 4 bars from the first
downbeat. The scheduler picks each bar's pattern when it reaches that bar.

Practice has no tempo. There the feature plays one soft rim click when the player resolves a note.

## Detection safety

Speaker drums reach the microphone. `NoteTracker` has two failure paths:

1. A hit raises the 300 ms reference level. Later recorder frames read ≥ 6 dB below it and arm a dip.
   The next hit is a ≥ 6 dB rise at the held pitch, and an extra repeat fires.
2. Snare noise in the YIN band (400–2600 Hz) bends pitch. The 80 ms hold absorbs single frames, but a
   roll is dense.

Defences:

- **Time-gated masking.** The scheduler maps each hit time to the frame clock (`performance.now()`)
  with `AudioContext.getOutputTimestamp()` and `outputLatency`. `analyseFrame` marks a frame `masked`
  when its newest sample is within `DRUM_MASK_MS` (start 30) after a hit. On a masked frame
  `NoteTracker.push` holds state: no candidate change, no release count, no dip-reference entry.
- **Spectral design.** Snare body below 400 Hz. Rattle and rim click high-passed above 3 kHz. Bass drum
  a 55–80 Hz sweep. Roll strokes 12 dB below a tap.
- **Headphones toggle.** Masking off. The drums do not reach the microphone.

A note that starts inside a mask is detected after it. The closed loop measures that lag.

## Sound path

Each voice (tap, accent, roll stroke, rim click, bass) is rendered once in TypeScript as PCM. Web Audio
plays the buffers with `AudioBufferSourceNode`. The offline test mixes the same buffers at the same times,
so test and app use identical samples.

## Closed loop

The virtual player renders a performance. The generator renders the drum track of a perfect run (tier
rising with the combo) and mixes it in. Level: peak 10 ms RMS of an accent relative to the recorder's
sustained RMS, at −20, −10 and −6 dB. Delay of the drum audio against the mask's assumed time: 0, 40 and
80 ms. Each case runs `runOffline` and the tracker with and without masking. A gap table prints missed
and extra onsets and onset lag p50/p95.

**Pass bar.** 0 extra and 0 missed at −10 dB with masking, every delay, four songs (2/4, 4/4, 3/4, 6/8).
−6 dB is reported only.

**On failure.** The volume slider is capped at the highest passing level. If no level passes, drums play
only with the headphones toggle on, and the toggle reads "Use headphones".

## Non-goals

- No change to grades, stars, score or leaderboard.
- No new songs. British Grenadiers needs a verified public-domain source first.
- No browser echo cancellation (rejected in design-decisions).

## Decisions

Every row: my call, 2026-12-01, revisit.

| Decision | Choice | Rationale |
|---|---|---|
| Default | `fifeDrum` off | It plays sound. The player opts in. |
| Tier source | `Combo.multiplier` | One streak concept. A miss already steps down one. |
| Tier change | next bar | A pattern cut mid-bar sounds wrong. |
| Phrase | 4 bars | Songs carry no phrase marks. |
| Mask | 30 ms, hold state | Set from the gap table. Widen only on a failing case. |
| Synthesis | pre-rendered PCM | Test and app play the same samples. |
| Rejected: OfflineAudioContext in tests | no | Absent in Node. A second render path can drift. |
| Practice | rim click, no own toggle | No tempo. One fewer setting. |
| Volume | 0–100 % slider, capped | Microphone level depends on the phone. |
| Fallback | cap, else headphones | Polyphonic research, recommendation 3. |

## Human check

On each child's Android phone: one song with drums at the default volume. Record the drum-to-recorder
ratio at the microphone and any extra notes in the follow-up tracker.

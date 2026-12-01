# Instrument Setting (Soprano, Alto, Tenor) — Design

**Date:** 2026-12-01. **Plan:** [2026-12-01-instruments.md](2026-12-01-instruments.md).
**Depends on:** [2026-12-01-drills-and-tone.md](2026-12-01-drills-and-tone.md) (feature registry, `analyseFrame`, virtual player, offline harness).

## Intent

A player with an alto or tenor recorder plays every song. The detector hears the right notes, and the legend shows that instrument's fingerings.

## Goals

- One instrument per device, chosen in Settings or on the song screen. The default is soprano.
- Detection, fingering legend, lanes and staff follow the chosen instrument.
- Each song fits the instrument's range by a deterministic transposition.
- Closed loop: virtual alto and tenor performances pass through the app's detection code, and tests measure the result.

## Non-goals

- Bass, sopranino, German fingering, alto read in C fingering.
- Per-song instrument choice, player profiles, a new stored notation.

## Constraints

- Stored songs keep written soprano-style C notation, MIDI 60–86 (`src/song/validate.ts`).
- The microphone buffer is 2048 samples (`AnalyserNode.fftSize`). Sample rate is 44.1 or 48 kHz.
- `mic.ts` and the offline harness share `analyseFrame`, so app and tests cannot diverge.
- The feature can be switched off (`.claude/rules/closed-loop.md`).

## Approaches

1. **One instrument record (chosen).** `src/song/instruments.ts` holds YIN range, written offset, written range, shift candidates and fingering table per instrument. Every call site takes an `Instrument`.
2. **Transpose at the detector only.** Maps alto pitch onto soprano notes, so the alto legend shows soprano shapes. Rejected.
3. **Song copies per instrument.** Triples the library and the share codec. Rejected.

## Decisions

Each one is my call, 2026-12-01, revisit.

- **D1. Per device.** `settings.instrument: 'soprano' | 'alto' | 'tenor'` in `flute-hero.v1`, default `'soprano'`. A missing or bad value loads as `'soprano'`. Pickers: Settings (`instrument-<id>`) and the song screen next to the level picker (`song-instrument-<id>`). Both write the same setting.
- **D2. Written pitch.** Soprano: written = sounding − 12 (today). Tenor: a C instrument, written = sounding, same fingerings as soprano. Alto: an F instrument read at sounding pitch with F fingering (Swedish school convention), so written = sounding.
- **D3. Ranges (written).** Soprano 60–86. Alto 65–91 (F4–G6). Tenor 60–86 (C4–D6, sounding an octave below soprano).
- **D4. Fit rule.** Candidate shifts: soprano and tenor `[0, +12, −12]`, alto `[0, +12, −12, +7, −5]`. Choose the candidate with the fewest notes outside the instrument's range. A tie goes to the earliest candidate in the list, so no transposition wins, then octaves (letter names unchanged), then fifths. A fifth shift (+7 or −5) adds one sharp to `keySig`, and 7 wraps to −5. Because tenor's range equals the stored range, tenor never transposes. The transposed song is a runtime view and is never stored.
- **D5. YIN search range.** Soprano 400–2600 Hz, alto 330–1700 Hz, tenor 240–1250 Hz. The lowest notes sit 97 cents (alto F4, 349 Hz) and 149 cents (tenor C4, 262 Hz) above `fmin`.
- **D6. Buffer stays 2048.** At 48 kHz and `fmin` 240 Hz, `tauMax = 200` and the YIN window is `W = 2048 − 200 = 1848` samples (38.5 ms, 9.2 periods of 240 Hz). YIN needs about 2 periods plus the maximum lag, 600 samples. 2048 is 3.4× that. At 44.1 kHz, `tauMax = 183` and `W = 1865`. Cost per frame grows from 231k to 370k multiply-adds (1.6×). The plan records tenor frame time.
- **D7. Fingering.** Tenor uses the soprano table. Alto uses the table below. Each alto entry is the soprano shape for the note a fourth lower (`ALTO[m] = BAROQUE[m − 5]`), so a child sees the same shapes on both instruments. C♯5 (73) keeps the teacher's full hole 6, as soprano G♯4 does. Dolmetsch lists a half hole 6. The other 26 entries match the chart.
- **D8. Record mode.** Recording uses the chosen instrument's detection. Before saving, notes are fitted into 60–86 with the same fit rule and the soprano range.
- **D9. Feature `instruments`.** Default on. Off: soprano only, both pickers hidden, the stored setting ignored.

## Alto fingering table (data to copy)

Source: Dolmetsch online, text fingering chart, "F recorders" baroque column (www.dolmetsch.com/textfingeringchart.htm, fetched 2026-11-30). Dolmetsch notation: `0` thumb, `x` pinched thumb, `6a 6b` both halves of a double hole, `6a` alone a half hole, `close` bell closed.

| MIDI | Note | Thumb | Holes 1–7 | Bell | Dolmetsch |
|---|---|---|---|---|---|
| 65 | F4 | 1 | 1 1 1 1 1 1 1 | | 0 1 2 3 4 5 6a 6b 7a 7b |
| 66 | F♯4 | 1 | 1 1 1 1 1 1 h | | 0 1 2 3 4 5 6a 6b 7a |
| 67 | G4 | 1 | 1 1 1 1 1 1 0 | | 0 1 2 3 4 5 6a 6b |
| 68 | G♯4 | 1 | 1 1 1 1 1 h 0 | | 0 1 2 3 4 5 6a |
| 69 | A4 | 1 | 1 1 1 1 1 0 0 | | 0 1 2 3 4 5 |
| 70 | B♭4 | 1 | 1 1 1 1 0 1 1 | | 0 1 2 3 4 6a 6b 7a 7b |
| 71 | B4 | 1 | 1 1 1 0 1 1 0 | | 0 1 2 3 5 6a 6b |
| 72 | C5 | 1 | 1 1 1 0 0 0 0 | | 0 1 2 3 |
| 73 | C♯5 | 1 | 1 1 0 1 1 **1** 0 | | 0 1 2 4 5 6a (half 6) |
| 74 | D5 | 1 | 1 1 0 0 0 0 0 | | 0 1 2 |
| 75 | E♭5 | 1 | 1 0 1 1 0 0 0 | | 0 1 3 4 |
| 76 | E5 | 1 | 1 0 0 0 0 0 0 | | 0 1 |
| 77 | F5 | 1 | 0 1 0 0 0 0 0 | | 0 2 |
| 78 | F♯5 | 0 | 1 1 0 0 0 0 0 | | 1 2 |
| 79 | G5 | 0 | 0 1 0 0 0 0 0 | | 2 |
| 80 | G♯5 | 0 | 0 1 1 1 1 1 0 | | 2 3 4 5 6a 6b |
| 81 | A5 | h | 1 1 1 1 1 0 0 | | x 1 2 3 4 5 |
| 82 | B♭5 | h | 1 1 1 1 0 1 0 | | x 1 2 3 4 6a 6b |
| 83 | B5 | h | 1 1 1 0 1 0 0 | | x 1 2 3 5 |
| 84 | C6 | h | 1 1 1 0 0 0 0 | | x 1 2 3 |
| 85 | C♯6 | h | 1 1 0 1 0 0 0 | | x 1 2 4 |
| 86 | D6 | h | 1 1 0 0 0 0 0 | | x 1 2 |
| 87 | E♭6 | h | 1 1 0 0 1 1 0 | | x 1 2 5 6a 6b |
| 88 | E6 | h | 1 1 0 1 1 0 0 | | x 1 2 4 5 |
| 89 | F6 | h | 1 0 0 1 1 0 0 | | x 1 4 5 |
| 90 | F♯6 | h | 1 0 1 1 0 1 0 | closed | x 1 3 4 6a 6b close |
| 91 | G6 | h | 1 0 1 1 0 1 0 | | x 1 3 4 6a 6b |

`h` = 0.5 (`Hole` in `src/song/fingering.ts`). Bold marks the one deviation from Dolmetsch (D7).

## Design

- `src/song/instruments.ts`: `InstrumentId`, `Instrument`, `INSTRUMENTS`, `fitSong(song, inst) → { song, shift }`, `fingeringFor(midi, inst)`. Alto table `ALTO` in `src/song/fingering.ts`.
- `src/audio/pitch.ts`: `freqToWritten(freq, writtenOffset = −12)`. `src/audio/analyse.ts`: `analyseFrame(buf, sr, t, inst = SOPRANO)` passes `fmin`/`fmax` to YIN and `writtenOffset` to `freqToWritten`. `openMic(inst)`. `src/pitch-test.ts` reads the stored instrument.
- `src/ui/playScreen.ts` plays `fitSong(song, inst).song`, so matcher, lanes, staff and legend see fitted notes. A shifted song shows a chip (`testid` `transposed`).
- Virtual player option `instrument` renders sounding pitch `written − writtenOffset`. `runOffline(audio, sr, hop, instrument)`.

## Verification

- Unit: fit rule cases, alto table equals the table above, `freqToWritten` per instrument, store round-trip and bad-value fallback.
- Closed loop: for each instrument, a chromatic scale across its whole written range is rendered by the virtual player at sounding pitch, run through `runOffline` and `NoteTracker`, and every written note is recovered (pitch exact, onset ±30 ms). A gap report prints, per instrument, detected vs expected for the lowest 3 and highest 3 notes, mean cents error and frame time.
- e2e: a tenor WAV completes Practice of a library song with 3 stars. With `feature-instruments` off, no picker renders.
- Human check (tracker): a real alto and a real tenor play the pitch test page and one song.

# Instrument Setting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A child with an alto or a tenor recorder picks that instrument once, and every song plays with the right notes heard and the right fingerings shown.

**Scope:** In: instrument model and alto fingering table, per-instrument detection, the fit rule, the `instrument` setting and both pickers, the `instruments` feature toggle, Record mode on alto/tenor, closed-loop tests and e2e. Out: bass, sopranino, German fingering, per-song instrument, alto in C fingering.

**Verification:** `npm run gate` exits 0 (typecheck, unit, build, e2e). CI runs the same plus `python3 scripts/check_context_budget.py`. Closed loop without a human: the virtual player renders a chromatic scale across each instrument's whole range at sounding pitch, `runOffline` + `NoteTracker` recover every written note, and a gap report prints detected vs expected at the range edges. e2e: a tenor WAV completes Practice with 3 stars through Chromium's fake mic. **Prerequisite:** the drills-and-tone plan has merged to `main` (`src/features.ts`, `src/audio/analyse.ts`, `tests/helpers/virtualPlayer.ts`, `tests/helpers/offline.ts`). Branch this plan's worktree from that `main`. Human check later: a real alto and a real tenor on the pitch test page and one song.

**Architecture:** One record per instrument in `src/song/instruments.ts` carries the YIN range, written offset, written range, shift candidates and fingering table. `analyseFrame` takes the instrument, so mic and harness stay one code path. Songs stay stored in 60–86. `fitSong` makes a runtime view that fits the instrument.

**Tech Stack:** Existing (Vite 8, TypeScript 7, Vitest 5, Playwright, Web Audio, Canvas).

**Spec:** [docs/plans/2026-12-01-instruments-design.md](2026-12-01-instruments-design.md). Directive: [.claude/rules/closed-loop.md](../../.claude/rules/closed-loop.md).

## Global Constraints

- `InstrumentId = 'soprano' | 'alto' | 'tenor'`. Default `'soprano'`. Stored as `settings.instrument` in `flute-hero.v1`. Missing or invalid → `'soprano'`.
- Written = sounding + `writtenOffset`: soprano −12, alto 0, tenor 0.
- YIN `fmin`/`fmax`: soprano 400/2600 Hz, alto 330/1700 Hz, tenor 240/1250 Hz. Threshold 0.12 for all. Buffer 2048 for all (spec D6).
- Written ranges: soprano 60–86, alto 65–91, tenor 60–86.
- Shift candidates in tie order: soprano and tenor `[0, 12, -12]`, alto `[0, 12, -12, 7, -5]`. Fewest notes out of range wins, ties go to the earlier candidate. +7 and −5 add one sharp to `keySig` (7 → −5).
- Stored songs stay 60–86 (`src/song/validate.ts` unchanged). Fitted songs are never stored.
- Feature id `instruments`, default on. Off = soprano everywhere, no picker rendered.
- English UI strings in `src/i18n/en.ts`. 360 px portrait.

## Review Focus

1. **One code path.** `mic.ts` and `runOffline` both call `analyseFrame(buf, sr, t, inst)`. No instrument logic lives in a test helper alone. Task 2.
2. **Soprano unchanged.** With `instrument` unset, every existing unit and e2e test passes unchanged and `analyseFrame` output equals the pre-plan output on the same buffer. Tasks 2, 5.
3. **Range edges measured.** The gap report shows the lowest 3 and highest 3 notes per instrument, detected vs expected. Tenor C4 (262 Hz) and alto F4 (349 Hz) are recovered. Task 2.
4. **Alto table is data, checked.** `ALTO` equals the spec table entry by entry. C♯5 (73) is the one deviation from Dolmetsch. Task 1.
5. **Feature off leaves no trace.** With `instruments` off and `settings.instrument = 'tenor'` stored, detection is soprano and no picker renders. Tasks 3, 5.

---

### Task 1: Instrument model, alto table and fit rule

**Files:** Create `src/song/instruments.ts`, `tests/song/instruments.test.ts`; Modify `src/song/fingering.ts`, `tests/song/fingering.test.ts`.

**Interfaces:**
- `export type InstrumentId = 'soprano' | 'alto' | 'tenor'`
- `export type Instrument = { id: InstrumentId; fmin: number; fmax: number; writtenOffset: number; range: [number, number]; shifts: number[]; fingering: Record<number, Fingering> }`
- `export const INSTRUMENTS: Record<InstrumentId, Instrument>`; `export const SOPRANO = INSTRUMENTS.soprano`
- `export function fitSong(song: Song, inst: Instrument): { song: Song; shift: number }` (pure, input not mutated)
- `fingering.ts`: `export const ALTO: Record<number, Fingering>` (65–91, copied from the spec table); `fingeringFor(midi: number, inst: Instrument = SOPRANO): Fingering | null`

- [x] Step 1: failing tests. `ALTO matches the spec table` (27 entries, each equal to the spec row). `alto shapes mirror soprano a fourth lower` (`ALTO[m]` deep-equals `BAROQUE[m-5]` for 65–91). `tenor uses the soprano table`. `fitSong keeps a soprano song` (every library song → shift 0). `fitSong never moves tenor` (every library song → shift 0). `alto: C4–C5 song moves up an octave` (60–72 → shift 12). `alto: in-range song stays` (65–86 → 0). `alto: fifth when no octave fits` (notes 62 and 82: shifts 0, 12, −12, −5 each leave 1 note out, +7 gives 69 and 89 → assert shift 7 and `keySig` +1). `keySig wraps 7 to -5`. `fitSong does not mutate its input`.
- [x] Step 2: `npx vitest run tests/song` — FAIL.
- [x] Step 3: implement. Step 4: `npm run gate` — exit 0.
- [x] Step 5: Commit `feat: instrument model, alto fingering and fit rule`.

### Task 2: Per-instrument detection and the closed loop

**Files:** Modify `src/audio/pitch.ts`, `src/audio/analyse.ts`, `src/audio/mic.ts`, `src/pitch-test.ts`, `tests/helpers/virtualPlayer.ts`, `tests/helpers/offline.ts`, `tests/audio/pitch.test.ts`, `tests/audio/yin.test.ts`; Create `tests/loop/instruments.test.ts`.

**Interfaces:**
- `freqToWritten(freq: number, writtenOffset = -12): { midi: number; cents: number }`
- `analyseFrame(buf: Float32Array, sampleRate: number, t: number, inst: Instrument = SOPRANO): AnalysedFrame` — YIN with `inst.fmin`/`inst.fmax`, `freqToWritten(f, inst.writtenOffset)`.
- `openMic(inst: Instrument = SOPRANO): Promise<Mic>`.
- `PerformanceOpts.instrument?: InstrumentId` — sounding MIDI = written − `writtenOffset`.
- `runOffline(audio, sampleRate, hopSamples = 800, inst: Instrument = SOPRANO)`; `trackOffline(frames)` unchanged.

- [x] Step 1: failing tests. `freqToWritten per instrument` (261.63 Hz → alto/tenor 60, soprano 48). `yin finds tenor C4 and alto F4` (`tests/helpers/tone.ts`, 261.63 Hz with fmin 240 and 349.23 Hz with fmin 330, within ±10 cents, at 44.1 and 48 kHz). `soprano frame unchanged` (same buffer, `analyseFrame` with default equals the value captured before the change). `closed loop: every written note per instrument` — for each instrument render a chromatic scale over its range (0.5 s per note, 100 bpm) with `renderPerformance(song, { instrument })`, run `runOffline` + `trackOffline`, assert onsets equal the scale 1:1 (pitch exact, onset ±30 ms). `gap report` — prints a table per instrument: lowest 3 and highest 3 notes (expected, detected, cents error, onset Δms), plus mean `analyseFrame` time per frame for tenor vs soprano. Assert zero misses. Paste the table into the task report.
- [x] Step 2: FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0, e2e count unchanged.
- [x] Step 5: stub check: set tenor `fmin` to 400, confirm `closed loop` fails on tenor C4–G4, restore from a copy (`cp x x.bak`).
- [x] Step 6: Commit `feat: per-instrument pitch detection with closed-loop range test`.

### Task 3: Setting, feature toggle and Settings picker

**Files:** Modify `src/storage/store.ts`, `tests/storage/store.test.ts`, `src/features.ts`, `tests/features.test.ts`, `src/ui/settingsSheet.ts`, `src/i18n/en.ts`.

**Interfaces:** `Settings.instrument: InstrumentId`; `setSettings({ instrument })` ignores invalid ids; `FeatureId` gains `'instruments'` (default on); `export function currentInstrument(store: Store): Instrument` in `src/features.ts` — `SOPRANO` when the feature is off, else `INSTRUMENTS[settings.instrument]`. Settings sheet: segmented picker, `data-testid` `instrument-soprano|alto|tenor`, `aria-pressed` on the active one, hidden when the feature is off.

- [x] Step 1: failing tests. `instrument defaults to soprano`. `instrument round-trips`. `invalid stored instrument loads as soprano` (`'bass'`, `3`). `a pre-plan blob loads unchanged`. `currentInstrument is soprano when the feature is off` (stored `'tenor'`, feature off → `SOPRANO`).
- [x] Step 2: FAIL. Step 3: implement. Step 4: gate — exit 0.
- [x] Step 5: Commit `feat: instrument setting and feature toggle`.

### Task 4: Play and Record screens follow the instrument

**Files:** Modify `src/ui/playScreen.ts`, `src/ui/recordScreen.ts`, `src/i18n/en.ts`, `src/ui/style.css`; Create `tests/ui/instrumentView.test.ts` if a pure helper is extracted.

**Interfaces:** `playScreen` resolves `inst = currentInstrument(store)` and plays `fitSong(song, inst).song` (matcher, lanes, staff, legend, Listen). `openMic(inst)`. Legend uses `fingeringFor(midi, inst)`. Song-screen picker next to the level picker, `data-testid` `song-instrument-<id>`, writes `settings.instrument` and re-renders. Chip `data-testid` `transposed` with `en.transposed(shift, instName)` ("Moved up an octave for alto") when `shift ≠ 0`. Record: `openMic(inst)`, then fit the recorded notes into 60–86 with `fitSong(recorded, SOPRANO)` before `saveSong` (spec D8).

- [x] Step 1: failing test for any extracted pure helper (e.g. `transposedLabel(12, 'alto')` → "Moved up an octave for alto"). Step 2: FAIL. Step 3: implement.
- [x] Step 4: gate — exit 0. Step 5: screenshots at 360×740: song screen with picker, alto play screen with the `transposed` chip and an alto legend.
- [x] Step 6: Commit `feat: play and record screens follow the instrument`.

### Task 5: e2e closed loop, docs and skill

**Files:** Create `e2e/instruments.spec.ts`; Modify `e2e/make-wav.ts` (render a tenor WAV and an alto WAV of a library song with the virtual player), `README.md`, `docs/ROADMAP.md`, `.claude/skills/recorder-audio/SKILL.md`, `.claude/skills/design-decisions/SKILL.md`.

- [x] Step 1: tests. `tenor completes Practice with 3 stars` (pick `song-instrument-tenor`, fake mic = tenor WAV, assert 3 stars on the end screen). `alto shows the transposed chip and completes Practice` (a song that needs +12). `feature off: soprano only` (toggle `feature-instruments` off, no `song-instrument-*` or `instrument-*` element, the soprano WAV still completes).
- [x] Step 2: `npm run gate` — exit 0, paste the e2e count. Stub check: make `currentInstrument` always return `SOPRANO`, confirm the tenor e2e fails, restore from a copy.
- [x] Step 3: docs. README: instrument setting. ROADMAP: mark this plan ready for close-out. recorder-audio skill: per-instrument YIN ranges and offsets, the 2048 buffer math (spec D6), the Task 2 gap table and tenor frame time, the alto table source and the C♯5 deviation. design-decisions skill: D2 (alto at pitch), D4 (fit rule), D8, and the rejected approaches 2 and 3 with rationale.
- [x] Step 4: Commit `test: instruments e2e; docs and skills`.
- [x] Step 5: MANUAL (kids, tracker "With the kids"): a real alto and a real tenor play the pitch test page (scale) and one song. Record instrument model and detection rate in recorder-audio.


## Close-out (2026-12-01)

Merged to `main` and live at https://jonaseck2.github.io/flute-hero/. Boxes ticked at close-out:
progress was tracked in the session's SDD ledgers, not in this file.

Evidence, `npm run gate` on branch `feat/grenadiers-fingering` (main plus this change), exit 0:

```
 Test Files  77 passed (77)
      Tests  1171 passed | 2 skipped (1173)
  63 passed (2.9m)
```

Open human checks (real recorders, phones, the kids' judgement) are in the tracker's Follow-ups
sheet, not here.

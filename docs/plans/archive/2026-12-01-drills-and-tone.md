# Drills and Tone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The children get quiet, positive feedback on clean tone and an optional 20–40 s drill after a song that targets their weakest spot; every feature in the game can be switched on or off.

**Scope:** In: feature toggles, a virtual player and offline closed-loop harness, tone measurement, weakness model, drill generators, UI (gold rings, end-screen tone line and drill offer, drill route, air-needle screen), e2e. Out: band, duets, alto/tenor (separate plans).

**Verification:** `npm run gate` exits 0 (typecheck, unit, build, e2e); CI runs the same. The closed loop is proven without a human: the virtual player renders imperfect performances (sharp, flat, wobbly, breathy, late, wrong, squeaky, merged repeats), the offline harness runs them through the same detection code as the app, and tests assert the detected outcome; a gap report prints detected vs expected per imperfection. e2e plays virtual-player WAVs through Chromium's fake mic. Human check later: a real recorder played sharp on purpose shows "less air".

**Architecture:** Extract the per-frame analysis from `src/audio/mic.ts` into a pure `analyseFrame` used by both the mic and an offline harness, so tests and app cannot diverge. Tone and weakness are pure modules. Drills are generated `Song`s run by the existing engines, except the air-needle drill, which is a small screen. A feature registry gates every optional feature.

**Tech Stack:** Existing (Vite 8, TypeScript 7, Vitest 5, Playwright, Web Audio, Canvas).

**Spec:** [docs/plans/2026-12-01-drills-and-tone-design.md](2026-12-01-drills-and-tone-design.md). Directive: [.claude/rules/closed-loop.md](../../.claude/rules/closed-loop.md).

## Global Constraints

- Tone never changes grades, stars, score, mastery or the leaderboard. No red. Unclean notes get no mark.
- Clean cut-offs in one file (`src/game/toneConfig.ts`): |cents| ≤ 25, wobble σ ≤ 12 cents, clarity ≥ 0.85, attack clarity ≥ 0.70, no squeak.
- Weakness needs ≥ 3 occurrences across the last 10 runs of a song before a drill is offered.
- Drills: 20–40 s, never mid-song, always skippable; notes inside 60–86, beats on the 1/12 lattice.
- Air needle green band ±15 cents, hold 4 s. Recorder: more air → sharper.
- Feature ids (default on unless noted): `staff`, `legend`, `tone`, `drills`, `weeklyGoal`, `themes`, `leaderboard`. Stored as `settings.features: Record<id, boolean>` in `flute-hero.v1`; missing → default.
- English UI strings in `src/i18n/en.ts`. 360 px portrait.

## Review Focus

1. **A clean virtual performance must be 100 % clean.** If the synthetic clean tone isn't clean, the cut-offs or the measurement are wrong. Test: Task 3.
2. **App and harness share code.** `mic.ts` and the offline harness both call `analyseFrame`; a test asserts the harness matches YIN/levelDb directly. Task 2.
3. **Tone never leaks into scoring.** A run with every note 40 cents sharp keeps the same grades and stars as a clean run. Task 3.
4. **A feature switched off leaves no trace.** With `tone` and `drills` off, no rings, no tone line, no drill button. Task 7 e2e.
5. **Old data.** A store without note stats or features loads unchanged. Task 4.

---

### Task 1: Feature registry and toggles

**Files:** Create `src/features.ts`, `tests/features.test.ts`; Modify `src/storage/store.ts`, `src/ui/settingsSheet.ts`, `src/i18n/en.ts`, and the call sites of staff, legend, weekly goal, themes, leaderboard.

**Interfaces:** `export type FeatureId = 'staff'|'legend'|'tone'|'drills'|'weeklyGoal'|'themes'|'leaderboard'`; `export const FEATURES: { id: FeatureId; label: string; help: string; default: boolean }[]`; `export function isOn(store: Store, id: FeatureId): boolean`; store `getSettings().features`, `setSettings({ features })` (validated). Settings sheet section "Features" with one toggle per entry (`data-testid` `feature-<id>`).

- [x] Step 1: failing tests: defaults; `isOn` after `setSettings`; malformed `features` on load → defaults; v1/levels blobs load.
- [x] Step 2: run — FAIL. Step 3: implement and gate existing features behind `isOn` (off = element not rendered). Step 4: `npm run gate` — exit 0.
- [x] Step 5: Commit `feat: feature registry and toggles`.

### Task 2: Shared frame analysis, virtual player and offline harness

**Files:** Create `src/audio/analyse.ts`, `tests/helpers/virtualPlayer.ts`, `tests/helpers/offline.ts`, `tests/loop/closedLoop.test.ts`; Modify `src/audio/mic.ts`, `e2e/make-wav.ts` (use the virtual player).

**Interfaces:**
- `analyseFrame(buf: Float32Array, sampleRate: number, t: number): Frame & { clarity: number }` — exactly what `mic.ts` computes per frame today (YIN on 2048, `levelDb` over 10 ms, `freqToWritten`), now also returning YIN clarity. `mic.ts` calls it.
- `renderPerformance(song: Song, opts: { tempo?: number; jitterMs?: number; lateMs?: number; centsOffset?: number; wobbleCents?: number; breathNoise?: number; squeakAt?: number[]; wrongAt?: Record<number, number>; mergeRepeats?: boolean; seed?: number; sampleRate?: number }): Float32Array` — recorder-like tone (harmonics 1, .3, .15), tongued-repeat dips (25 ms, −10 dB) unless `mergeRepeats`.
- `runOffline(audio: Float32Array, sampleRate: number, hopSamples = 800): Frame[]` — slides a 2048 window and calls `analyseFrame`.

- [x] Step 1: failing tests: clean render of 3 library songs → NoteTracker onsets match the score's notes 1:1 (pitch and ±30 ms); `centsOffset: 40` → mean detected cents 40 ± 5; `wrongAt` → that note's onset is the wrong pitch; `mergeRepeats` → one onset for two equal notes; a **gap report** test prints a table (imperfection → detected vs expected) and asserts no gap on the clean case.
- [x] Step 2: run — FAIL. Step 3: implement; keep e2e WAV output identical in behaviour. Step 4: `npm run gate` — exit 0 (e2e still 9 passed).
- [x] Step 5: Commit `feat: shared frame analysis, virtual player and offline closed-loop harness`.

### Task 3: Tone measurement

**Files:** Create `src/game/tone.ts`, `src/game/toneConfig.ts`, `tests/game/tone.test.ts`; Modify `src/audio/tracker.ts` (expose the held note's frames: cents and clarity since onset).

**Interfaces:** `type ToneSample = { midi: number; cents: number; wobble: number; clarity: number; attack: number; squeak: boolean }`; `toneOf(frames: (Frame & {clarity:number})[]): ToneSample`; `isClean(s): boolean`; `toneTip(samples): 'lessAir'|'moreAir'|'steady'|'cover'|'softStart'|'softer'|null`; tracker: `heldFrames(): (Frame & {clarity:number})[]` for the current note, reset on onset.

- [x] Step 1: failing tests, all via the virtual player + offline harness: clean → 100 % clean; `centsOffset +40` → tip `lessAir`; `−40` → `moreAir`; `wobbleCents 30` → `steady`; `breathNoise 0.4` → `cover` (measure what clarity the noise level gives and set the test from the measured gap — record it in the test comment); squeaks → `softer`; grades/stars of a +40-cent run equal the clean run (Review Focus 3).
- [x] Step 2: FAIL. Step 3: implement. Step 4: gate. Step 5: Commit `feat: tone measurement`.

### Task 4: Note stats and weakness model

**Files:** Create `src/game/weakness.ts`, `tests/game/weakness.test.ts`; Modify `src/storage/store.ts` (+ tests).

**Interfaces:** `type NoteStat = { midi: number; prevMidi: number | null; grade: Grade | null; cents: number; clean: boolean; dtMs: number | null; beats: number }`; store `addRunStats(songId, stats: NoteStat[])` keeping the last 10 runs, `getRunStats(songId): NoteStat[][]`; `type Weakness = { kind: 'note'|'transition'|'air'|'tonguing'|'rhythm'; midi?: number; from?: number; to?: number; airDir?: 'sharp'|'flat'|'wobble'; beats?: number; evidence: number }`; `pickWeakness(runs: NoteStat[][]): Weakness | null` (≥ 3 occurrences; priority: transition > note > air > tonguing > rhythm when tied on evidence).

- [x] Steps: failing tests (each kind detected from synthetic stats; < 3 occurrences → null; deterministic), FAIL, implement, gate, Commit `feat: note stats and weakness model`.

### Task 5: Drill generators

**Files:** Create `src/game/drills.ts`, `tests/game/drills.test.ts`.

**Interfaces:** `type Drill = { kind: Weakness['kind']; title: string; song: Song | null; air?: { midi: number; holdS: number; bandCents: number } }`; `makeDrill(w: Weakness, source: Song): Drill` — note: the note ×4 on beats then a 4-note phrase from the source around it; transition: the pair ×4 (tempo stepping is UI); tonguing: 8 eighth-note repeats; rhythm: the source bar with the weakest rhythm; air: `song: null`, `air` set.

- [x] Steps: failing tests (20–40 s at the song's bpm; midi 60–86; 1/12 lattice; each kind), FAIL, implement, gate, Commit `feat: drill generators`.

### Task 6: UI — rings, end-screen tone and drill offer, drill route, air needle

**Files:** Modify `src/ui/lanes.ts` (gold ring on clean notes), `src/ui/playScreen.ts` (collect tone samples and note stats; pass to end screen; `addRunStats`), `src/ui/endScreen.ts` (`tone-line` "Tone: N % clean", `tone-tip`, `drill-offer`), `src/ui/router.ts`, `src/main.ts`; Create `src/ui/drillScreen.ts`, `src/ui/airNeedle.ts`; strings in `en.ts`. All gated by `isOn('tone')` / `isOn('drills')`.

- [x] Step 1: implement. Transition drills raise tempo 10 % per clean pass (max 3 steps). Drill end: "Nice — try the song again?" → link to the song, scrolled to that bar if possible.
- [x] Step 2: `npm run gate` — exit 0. Step 3: browser screenshots at 360×740 (gold rings, end screen with tone line + drill offer, air needle). Step 4: Commit `feat: tone rings, drill offer and drill screens`.

### Task 7: e2e closed loop, docs and skills

**Files:** Create `e2e/tone.spec.ts`; Modify `e2e/make-wav.ts` (render extra WAVs with the virtual player), `README.md`, `docs/ROADMAP.md`, `.claude/skills/recorder-audio/SKILL.md`.

- [x] Step 1: tests: clean WAV run → gold rings present and `tone-line` contains "100"; a +40-cent WAV run → `tone-tip` says "less air"; after 3 runs with a seeded weak transition the `drill-offer` appears and the drill completes in Practice; with `feature-tone` and `feature-drills` off → none of `tone-line`, `drill-offer`, rings (Review Focus 4).
- [x] Step 2: `npm run gate` — exit 0, paste the e2e count; stub check: make `isClean` return false, confirm the clean test fails, restore from a copy.
- [x] Step 3: docs: README (tone, drills, feature toggles); ROADMAP; skill: tone cut-offs, the measured gaps from Task 3, the virtual-player technique.
- [x] Step 4: Commit `test: closed-loop e2e for tone and drills; docs`.
- [x] Step 5: MANUAL (kids): play a song slightly sharp on purpose → "less air"; try the air needle; note results in the tracker.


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

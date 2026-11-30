# Learning Levels Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The children want to play harder songs and play longer, and they learn to read new school sheets faster: Easy, Medium and Hard form a learning ladder with positive judgements, a personal leaderboard, mastery that never drops, a scrolling staff, a baroque fingering legend on Easy and a configurable weekly goal.

**Scope:** In: everything in the design spec. Out: anything the spec lists as a non-goal (sibling comparison, fail states, letter grades, locked songs).

**Verification:** `npm run gate` exits 0 (typecheck, unit tests, build, Playwright e2e); CI runs the same command. New e2e proves with the fake microphone: an Easy Play-along run shows the fingering legend, ends with stars, a score and one leaderboard row; the staff toggle shows and hides the staff; Hard hides the legend. Prerequisites: Node 22, `npx playwright install chromium`. Delivery adds a human check: the children play one song on each level on their phones.

**Architecture:** New pure modules (`src/game/levels.ts`, `src/game/grading.ts`, `src/game/progress.ts`, `src/song/fingering.ts`, `src/ui/staffLayout.ts`) carry all rules and are unit-tested. `PlayAlong` and `Practice` gain level options. The store gains v2 fields that default when absent. The UI layer (play screen, end screen, song list, a settings sheet) wires them in.

**Tech Stack:** Existing: Vite 8, TypeScript 7 strict, Vitest 5, Playwright, Canvas 2D, Web Audio.

**Spec:** [docs/plans/2026-11-30-learning-levels-design.md](2026-11-30-learning-levels-design.md) — read its "Decisions after the builder check" section; it overrides earlier lines.

## Global Constraints

- Levels: Easy tempo 0.70, Perfect ±150 ms, legend on, staff `dim`; Medium 0.85, ±100 ms, legend off, staff `equal`; Hard 1.00, ±60 ms, legend off, staff `lead`.
- Play-along hit window stays ±250 ms on every level. Great = ≤ min(2 × perfectMs, 200 ms). Good = ≤ 250 ms. Close = right pitch 250–400 ms off, or a pitch 1–2 semitones from the target within 250 ms. A note is swept as missed at +400 ms (plus the existing 0.1 s detection lag in the play screen).
- A hit on any unresolved note takes precedence over a Close. A neighbour-pitch Close does not resolve the note and breaks its first try. A late right-pitch Close resolves the note as Close.
- Points: Perfect 100, Great 70, Good 40, Close 10, optional note played 50. Multiplier ×1→×4, +1 step after 8 Perfect/Great/Good in a row; a missed required note −1 step (min ×1); Close holds.
- Mastery weights: Perfect 1.0, Great 0.85, Good 0.7, Close 0, over required notes. Stored as a maximum. Only runs with tempo ≥ the level default count for mastery and the leaderboard.
- Leaderboard: top 5 runs by score per `songId:level`, Play along only.
- Weekly goal default `{ minutes: 10, days: 5 }`; minutes ∈ {5,10,15,20}, days 1–7. Weeks start Monday, local date. Counts seconds while a Practice or Play-along run listens.
- Latency offset `settings.latencyMs`, default 0, bounded −150…+150, moves halfway to the run's median signed Δt of graded hits.
- Never red; never show a lower score, a lost rank or a negative difference; no fail sound; misses get no label.
- Storage key stays `flute-hero.v1`; a v1 file loads unchanged with new fields defaulted. Every access in try/catch.
- Swedish strings only in `src/i18n/sv.ts`, short, matter-of-fact (players are 11 and 13).
- Portrait 360 px first, no horizontal scroll.
- The sheet photos in `/Users/jonasahnstedt/.claude/uploads/a0d708f1-8d66-445b-b603-c3a3a3a5de85/` are never committed.

## Review Focus

1. **A v1 player's saved songs and progress survive the upgrade.** Loading a v1 `flute-hero.v1` blob keeps every song and progress entry and adds defaults. Test: Task 4.
2. **Mic lag on a real phone.** A constant 80 ms lag must not make Perfect unreachable after two runs. Test: Task 4 (`nextLatency` converges) and Task 2 (offset applied).
3. **Easy with mostly short notes.** A song of all eighth notes still gets ≥ 50% main notes, and Practice on Easy never waits on an optional note. Tests: Tasks 1 and 3.
4. **Slow-tempo run on Hard.** It earns stars but never raises mastery or enters the leaderboard. Test: Task 4.
5. **A song with no bars to loop** (fewer than 4 bars). "Öva svåraste takterna" picks the whole song, never an empty range. Test: Task 2 (`hardestBars`).

---

## File structure

```
src/game/levels.ts        Level, LEVELS, mainNotes()                      (Task 1)
src/game/grading.ts       Grade, grade(), points, Combo, mastery(), hardestBars()   (Task 2)
src/game/playalong.ts     graded PlayAlong with level options              (Task 2)
src/game/practice.ts      optional notes on Easy                           (Task 3)
src/game/progress.ts      leaderboard, mastery store rules, weekly goal, themes, latency (Task 4)
src/storage/store.ts      v2 fields                                        (Task 4)
src/song/fingering.ts     baroque fingering table                          (Task 5)
src/ui/fingering.ts       legend drawing                                   (Task 5)
src/ui/staffLayout.ts     pure staff geometry                              (Task 6)
src/ui/staff.ts           staff canvas renderer                            (Task 6)
src/ui/playScreen.ts, lanes.ts       integration                           (Task 7)
src/ui/endScreen.ts                   score, leaderboard, offers           (Task 8)
src/ui/songList.ts, settingsSheet.ts, style.css   goal, mastery bars, themes (Task 9)
e2e/levels.spec.ts                    end-to-end                           (Task 10)
```

---

### Task 1: Levels and main notes

**Files:** Create `src/game/levels.ts`, `tests/game/levels.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Level = 'easy' | 'medium' | 'hard';
  export type LevelSpec = { tempo: number; perfectMs: number; legend: boolean; staff: 'dim' | 'equal' | 'lead' };
  export const LEVELS: Record<Level, LevelSpec>;
  export const LEVEL_ORDER: Level[];               // ['easy','medium','hard']
  export function mainNotes(song: Song): boolean[]; // true = required on Easy
  export function requiredNotes(song: Song, level: Level): boolean[]; // all true unless easy
  ```

- [ ] **Step 1: Failing tests:** `LEVELS.hard` → `{ tempo: 1, perfectMs: 60, legend: false, staff: 'lead' }` (and the other two per Global Constraints). For every song in `LIBRARY`: `mainNotes` marks ≥ 50% true, and every note with `beats >= 1` is true. A 4/4 song of 16 eighth notes from beat 0 → exactly the notes on beats 0 and 2 of each bar are true (50%). A 3/4 song with `pickupBeats: 1` → the first note (the pickup) is false unless ≥ 1 beat long, the note at beat 1 (bar start) is true. 6/8 strong beats are beat 0 and 1.5 of each bar (bar = 3 quarter beats). `requiredNotes(song,'medium')` is all true.
- [ ] **Step 2: Run** `npx vitest run tests/game/levels.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Bar length in quarter beats = `timeSig[0] * 4 / timeSig[1]`; bar start offset = `pickupBeats`. Fill to 50% with the longest remaining notes (ties: earlier first).
- [ ] **Step 4: Run** — Expected: PASS. Also `npx tsc --noEmit` exits 0.
- [ ] **Step 5: Commit** `feat: levels and Easy main notes`.

---

### Task 2: Grading, score, combo and graded PlayAlong

**Files:** Create `src/game/grading.ts`, `tests/game/grading.test.ts`; Modify `src/game/playalong.ts`, `tests/game/game.test.ts`

**Interfaces:**
- Consumes: `LevelSpec`, `requiredNotes` (Task 1); `TrackEvent`; `Song`, `Result`.
- Produces:
  ```ts
  export type Grade = 'perfect' | 'great' | 'good' | 'close';
  export const POINTS: Record<Grade, number>;          // 100/70/40/10
  export const OPTIONAL_POINTS = 50;
  export function gradeTiming(absDtMs: number, perfectMs: number): Grade | null; // null = > 400
  export class Combo { readonly multiplier: 1|2|3|4; readonly best: number; hit(g: Grade): void; miss(): void; }
  export function masteryOf(grades: (Grade | null)[], required: boolean[]): number; // 0..1
  export function hardestBars(song: Song, grades: (Grade | null)[], bars?: number): { fromBeat: number; toBeat: number };
  export type GradedJudgement = Judgement & { grade: Grade | null; optional: boolean; points: number; multiplier: number };
  export type PlayAlongOptions = { perfectMs: number; required: boolean[]; latencyMs: number };
  export type RunSummary = Result & { score: number; bestCombo: number; grades: (Grade | null)[]; mastery: number; dts: number[] };
  // PlayAlong: constructor(song, tempoFactor, opts?: PlayAlongOptions)  (opts default: Medium-like, all required, 0 ms)
  //   onEvent(e, songTime): GradedJudgement | null   — PlayAlong subtracts opts.latencyMs / 1000 from songTime itself
  //   tick(songTime): number[]; done(songTime): boolean; result(): Result; summary(): RunSummary
  ```
  `Judgement.kind` gains `'close'`. Stars/`Result` stay computed on required notes (first try = Perfect/Great/Good on first attempt).

- [ ] **Step 1: Failing tests** (in `grading.test.ts` and `game.test.ts`):
  - `gradeTiming(150,150)` → perfect; `151` → great; `200,150` → great; `201,150` → good; `250` → good; `300` → close; `401` → null. Hard: `61,60` → great, `121,60` → good.
  - Combo: 8 perfects → ×2; 32 → ×4 (cap); then `miss()` → ×3; Close keeps the multiplier and the run counter.
  - PlayAlong Easy (perfectMs 150, required from `mainNotes`): skipping every optional note → stars 3, no note marked missed; playing an optional note adds 50 × multiplier.
  - Neighbour note (+1 semitone) at the right time → `kind 'close'`, note unresolved; the right note 0.1 s later → hit with `firstTry false`.
  - Right pitch 0.32 s late → `kind 'close'`, resolved, grade close.
  - `latencyMs: 80` with every onset 80 ms late → all perfect on Hard.
  - `masteryOf` all perfect → 1; all good → 0.7; optional notes ignored.
  - `hardestBars` on a 2-bar song → the whole song; on a 12-bar song with misses in bars 5–8 → `{fromBeat: 16, toBeat: 32}` in 4/4.
  - Existing PlayAlong tests (equal notes late, wrong-then-right) stay green.
- [ ] **Step 2: Run** `npx vitest run tests/game` — Expected: FAIL.
- [ ] **Step 3: Implement.** Keep the v1 precedence: earliest unresolved same-pitch note inside ±0.25 s wins. Then the Close rules from Global Constraints. Sweep at +0.4 s.
- [ ] **Step 4: Run** `npx vitest run tests/game && npx tsc --noEmit` — Expected: PASS, exit 0.
- [ ] **Step 5: Commit** `feat: graded play-along with combo and mastery`.

---

### Task 3: Practice with optional notes on Easy

**Files:** Modify `src/game/practice.ts`, `tests/game/game.test.ts`

**Interfaces:**
- Consumes: `requiredNotes` (Task 1), `GradedJudgement` shape (Task 2: `grade`, `optional`; points 0 in Practice).
- Produces: `new Practice(song, required?: boolean[])`; `onEvent` returns hit grade `'perfect'` on first try else `'good'`, `'close'` for a pitch 1–2 semitones off (still waits), wrong otherwise. When the expected note is optional and the onset matches the next required note, it skips the optional note(s) and hits the required one.

- [ ] **Step 1: Failing tests:** required `[true,false,true]` with notes G,A,B: onsets G,B → done, stars 3. G,A,B → done, A graded optional. G, then A♯4 (70, one semitone below B) while B is expected → `'close'`, still waiting for B. Default constructor behaves exactly like v1 (existing tests green).
- [ ] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** `npx vitest run tests/game && npx tsc --noEmit` — PASS.
- [ ] **Step 5: Commit** `feat: practice skips optional notes on Easy`.

---

### Task 4: Progress rules and store v2

**Files:** Create `src/game/progress.ts`, `tests/game/progress.test.ts`; Modify `src/storage/store.ts`, `tests/storage/store.test.ts`

**Interfaces:**
- Consumes: `Level` (Task 1); `RunSummary` (Task 2 — if Task 2 is not merged yet, use the type shape from this plan).
- Produces, in `progress.ts` (pure):
  ```ts
  export type Run = { score: number; stars: 1|2|3; date: string; perfect: number; great: number; good: number; tempo: number };
  export function insertRun(top: Run[], run: Run): { top: Run[]; rank: number | null }; // rank 1-based, null if not in top 5
  export function counts(levelTempo: number, runTempo: number): boolean;               // runTempo >= levelTempo - 1e-9
  export function nextMastery(prev: number, run: number): number;                       // max
  export type Goal = { minutes: 5|10|15|20; days: number };
  export const DEFAULT_GOAL: Goal;                                                       // {10,5}
  export function weekProgress(secondsByDate: Record<string, number>, goal: Goal, today: string): { daysDone: number; complete: boolean };
  export function weekStart(isoDate: string): string;                                   // Monday
  export function drawTheme(unlocked: string[], all: string[], rand: () => number, unlockedThisWeek: boolean): string | null; // 1 in 4
  export function nextLatency(prevMs: number, dtsMs: number[]): number;                 // halfway to median, clamp ±150
  ```
- Produces, in `store.ts`: `Store` gains `getLevel(songId): Level`, `setLevel(songId, l)`, `getRuns(songId, l): Run[]`, `getMastery(songId, l): number`, `recordRun(songId, l, run: Run, mastery: number, levelTempo: number): { rank: number | null; masteryRose: number }`, `addPracticeSeconds(isoDate, s)`, `getPracticeSeconds(): Record<string, number>`, `getSettings(): { staff: boolean; latencyMs: number; goal: Goal; theme: string }`, `setSettings(p: Partial<…>)`, `getThemes(): string[]`, `unlockTheme(t)`, `offerShown(songId, l): boolean`, `markOffer(songId, l)`. All existing methods unchanged.

- [ ] **Step 1: Failing tests:** `insertRun` keeps 5 sorted, returns rank 1 for a new best, null below 5th. `counts(1, 0.5)` false. `weekProgress` with 10 min on Mon–Fri, goal {10,5} → complete; 9 min on a day doesn't count; dates of last week ignored (`weekStart('2026-11-30')` → `'2026-11-30'`, a Monday; `'2026-12-06'` → `'2026-11-30'`). `drawTheme` with rand 0.1 → a theme, 0.5 → null, `unlockedThisWeek` → null. `nextLatency(0,[80,80,80])` → 40, then → 60; clamp at 150. Store: a v1 blob `{songs:[…],progress:{…}}` loads with songs and progress intact and `getSettings()` = defaults (Review Focus 1); `recordRun` at tempo 0.5 on Hard returns `{rank:null, masteryRose:0}` and changes nothing (Review Focus 4); mastery never decreases.
- [ ] **Step 2: Run** `npx vitest run tests/game/progress.test.ts tests/storage` — FAIL.
- [ ] **Step 3: Implement.** **Step 4: Run** + `npx tsc --noEmit` — PASS.
- [ ] **Step 5: Commit** `feat: progress rules and store v2 fields`.

---

### Task 5: Baroque fingering table and legend

**Files:** Create `src/song/fingering.ts`, `src/ui/fingering.ts`, `tests/song/fingering.test.ts`

**Interfaces:**
- Produces: `type Hole = 0 | 1 | 0.5` (open, closed, half); `type Fingering = { thumb: Hole; holes: [Hole,Hole,Hole,Hole,Hole,Hole,Hole] }` (holes 6 and 7 double holes: 0.5 = one of the pair); `BAROQUE: Record<number, Fingering>` for written MIDI 60–86; `fingeringFor(midi): Fingering | null`; UI `renderFingering(f: Fingering, size: number): SVGSVGElement` (vertical recorder, thumb hole drawn left of hole 1).

- [ ] **Step 1: Failing tests:** keys 60..86 all present. C4 (60) all closed. F4 (65) baroque = thumb 1, holes `[1,1,1,1,0,1,1]`. F♯4 (66) = `[1,1,1,0,1,1,0]`. G♯4 (68) = `[1,1,0,1,1,1,0]`. Notes from E5 (76) upward use the half-closed thumb (0.5), as in the standard chart; C5 and D5 do not. Before finalising F♯ and G♯, open the teacher's drawings in the uploads folder (the "300-årig Koral" sheet shows Fiss, the "Pavane" sheet shows Giss) and make the test match them; report any difference from the standard chart.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** from a standard baroque soprano chart (written pitch). **Step 4: Run** + tsc — PASS.
- [ ] **Step 5: Commit** `feat: baroque fingering table and legend`.

---

### Task 6: Staff layout and renderer

**Files:** Create `src/ui/staffLayout.ts`, `src/ui/staff.ts`, `tests/ui/staffLayout.test.ts`

**Interfaces:**
- Consumes: `Song`, `keySig`, `timeSig`.
- Produces: `staffY(midi: number, keySig: number): { step: number; accidental: '♯'|'♭'|'♮'|null }` (step 0 = E4 bottom line, 1 = F4 space, …; B4 = 4 middle line), `ledgerLines(step): number[]`, `barBeats(song): number[]` (beats of bar lines, honouring pickup), `headKind(beats): 'filled' | 'open'` (open for ≥ 2 beats); `class StaffView { constructor(canvas: HTMLCanvasElement); draw(song: Song, pos: number, current: number, opacity: number, now: number): void }` — scrolling right-to-left with the playhead at 30% of the width, clef and key signature fixed at the left, current note filled in `laneHue` colour.

- [ ] **Step 1: Failing tests:** `staffY(64,0).step` = 0 (E4), `71` → 4 (B4), `60` → −2 with ledger `[-2]`, `86` (D6) → 10 with ledger `[10]`. `staffY(66,1).accidental` null (in key), `staffY(66,0)` → '♯', `staffY(70,-1)` null, `staffY(71,-1)` → '♮'. `barBeats` of a 3/4 song with pickup 1 starts `[1,4,7,…]`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (renderer has no unit test; it is checked in Task 7's screenshots). **Step 4: Run** + tsc — PASS.
- [ ] **Step 5: Commit** `feat: scrolling staff layout and renderer`.

---

### Task 7: Play screen integration

**Files:** Modify `src/ui/playScreen.ts`, `src/ui/lanes.ts`, `src/i18n/sv.ts`, `src/ui/style.css`

**Interfaces:**
- Consumes: Tasks 1–6.
- Produces: level picker (`data-testid` `level-easy|level-medium|level-hard`), tempo slider moved under a "Mer" disclosure, defaulting to the level's tempo; staff toggle `staff-toggle`; staff canvas `staff` (present in DOM only when visible); fingering legend `fingering` beside "Nästa" (Easy, or long press); judgement pop label `grade` (text Perfekt/Bra/Okej/Nära… — copy left to the builder, Swedish); score `score` and multiplier `combo` in the header during Play along; optional notes drawn smaller and paler; Hard blocks as 40% outlines; route `#/play/<id>?mode=practice&bars=<from>-<to>` loops that beat range in Practice until two clean passes, then shows "Klart! Spela hela låten?". Seconds while listening go to `store.addPracticeSeconds`. After a Play-along run: `store.setSettings({ latencyMs: nextLatency(...) })`.

- [ ] **Step 1:** Implement. Keep the v1 data-testids working (`start`, `mode-practice`, `mode-playalong`, `stars`, …).
- [ ] **Step 2: Check** `npx vitest run && npx tsc --noEmit && npm run build` — exit 0; existing e2e `npm run gate` stays green.
- [ ] **Step 3: Browser check** at 360×740 (chrome-devtools MCP, isolated page): screenshots of Easy (legend, dim staff, bright blocks), Hard (staff leads, outlined blocks), and the "Mer" disclosure; no horizontal scroll; no red.
- [ ] **Step 4: Commit** `feat: levels, staff, legend and grades on the play screen`.

---

### Task 8: End screen

**Files:** Modify `src/ui/endScreen.ts`, `src/i18n/sv.ts`, `src/ui/style.css`

**Interfaces:**
- Consumes: `RunSummary`, `store.recordRun`, `insertRun` rank, `masteryRose`, `offerShown/markOffer`, `hardestBars`, `drawTheme/unlockTheme`, `weekProgress`.
- Produces: `data-testid`s `end-score`, `end-combo`, `leaderboard` (rows `lb-row`, new row has class `is-new`), `mastery` (shows "+N %" only when it rose), `offer-next` ("Redo för Medium?"), `loop-hardest`, `theme-unlocked`, `slow-tempo` ("Övningstempo" when the run doesn't count). Practice end screen unchanged except a "Close" count is not shown.

- [ ] **Step 1:** Implement per spec "End screen" and decisions 2–3. No difference to the best, no lost rank.
- [ ] **Step 2: Check** `npx vitest run && npx tsc --noEmit && npm run build`.
- [ ] **Step 3: Commit** `feat: end screen with score, leaderboard, mastery and offers`.

---

### Task 9: Song list, weekly goal and settings sheet

**Files:** Modify `src/ui/songList.ts`, `src/i18n/sv.ts`, `src/ui/style.css`; Create `src/ui/settingsSheet.ts`

**Interfaces:**
- Produces: week ring `week-ring` ("2 av 5 dagar"), `week-done` when complete; settings button `settings` opening a sheet with goal minutes (`goal-minutes` select 5/10/15/20), days (`goal-days` 1–7), theme picker (`theme-<name>` for unlocked themes plus the default), staff default toggle; mastery bar per song row `mastery-<id>` with the level letter E/M/H of its highest mastery. Three theme palettes as CSS custom-property sets on `:root[data-fh-theme=…]` (no red).

- [ ] **Step 1:** Implement. **Step 2: Check** unit + tsc + build. **Step 3:** Screenshot the list and the sheet at 360×740. **Step 4: Commit** `feat: weekly goal, settings sheet and mastery on the song list`.

---

### Task 10: End-to-end and delivery

**Files:** Create `e2e/levels.spec.ts`; Modify `README.md`, `docs/ROADMAP.md`, `.claude/skills/recorder-audio/SKILL.md` (if detection facts changed)

- [ ] **Step 1: Write tests** with the existing fake-microphone WAV: (a) open the e2e song, choose `level-easy`, `mode-playalong`, `start` → `fingering` visible during the run; end shows `stars`, `end-score` > 0 and one `lb-row`. (b) `staff-toggle` hides and shows `staff`. (c) `level-hard` → `fingering` absent. Note the WAV plays at the song's 100% tempo; set the slider via "Mer" to 100% for Easy, or generate the WAV at the level tempo — choose one and say which.
- [ ] **Step 2: Run** `npm run gate` — expect exit 0 with the new specs passing. Stub check: make `renderFingering` return an empty svg, confirm (a) fails, restore from a copy, confirm green.
- [ ] **Step 3: Docs.** README: levels, judgements, leaderboard, weekly goal, settings. ROADMAP: move the three "Later" items to Now with this plan.
- [ ] **Step 4: Commit** `test: e2e for learning levels; docs`.
- [ ] **Step 5: MANUAL (parent + children).** On the phones: play one song on Easy, Medium and Hard; check the fingering legend against the teacher's charts; set the weekly goal. Note anything off in the follow-up tracker.

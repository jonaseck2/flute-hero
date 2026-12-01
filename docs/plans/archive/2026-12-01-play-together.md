# Play Together and Second Harmony Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two to six family members play one song on one phone. In Take turns they alternate phrases and each player sees their own column, grades and stars. In Team everyone plays the melody together for one team score. In Duet parts (behind a toggle, only if the synthetic test passes) each player plays their own part at the same time and gets their own stars. **Second harmony** (the parent's goal, merged into this plan 2026-12-01): one player plays a second voice while the app plays the melody, either learning a song's second part from the lanes or training the skill by ear on a four-step ladder that ends with free harmony and no lanes.

**Scope:** In: player list in settings (colour, initial, recorder), the mode picker, the turn planner with count-in bars, per-player judging for Take turns, octave-tolerant Team judging, the column and badge layouts, the together screen and end screen, per-player run storage, closed-loop tests per mode, e2e per mode, the Duet spike (gap table for 2, 3 and 4 parts), the harmony generator, the Duet judge and UI behind `duetParts`, docs and skills. Out: network play or a second phone, profiles, a Practice (wait-for-me) variant of any together mode, tone rings and drill offers on the together screen, drums and the march click in together modes, Listen for duet parts, written second parts in the library, calibration of player templates (research section 4).

**Verification:** `npm run gate` exits 0 (typecheck, unit, build, e2e). CI runs the same command plus `python3 scripts/check_context_budget.py`. Closed loop: `npx vitest run tests/loop/together.loop.test.ts` renders Take turns (2, 3 and 6 players, two or more timbres) and Team (summed unison, detuned and jittered) with the virtual player and asserts per-player grades. `npx vitest run tests/loop/duet.loop.test.ts` prints the Duet gap table (parts 2/3/4 × gap 0/−6/−12/−20 dB × quiet voice) and asserts that `DUET_MAX_PARTS` equals the highest part count that meets the spec bar. e2e: projects `together`, `team` and (if Duet ships) `duet` drive the real app through Chromium's fake microphone. Human checks later: listed in Task 9.

**Prerequisites:** Met on 2026-12-01: the progression plan ([plan](archive/2026-12-01-progression.md)) is merged to `main`. It edits `src/ui/playScreen.ts`, `src/storage/store.ts` and the run-stats path. Check: `git log main --oneline | grep -i "progression feature, persona"` prints a line, and `ls src/game/runStats.ts tests/helpers/playOffline.ts` lists both. Branch the worktree from that `main`. Fife & drum is merged (`DrumMask` in `analyseFrame`), checked by `ls src/audio/drumMask.ts`.

**Architecture:** Pure session classes own all judging: `TurnsSession` routes each analysed frame to the active player's `NoteTracker` and `PlayAlong`, `TeamSession` wraps one tracker and one octave-folding `PlayAlong`, and `DuetSession` runs a score-informed `DuetJudge` on raw 4096-sample buffers. The together screen and the offline harness drive the same session classes, so the test and the app cannot diverge. The analysed instrument can change per frame (`InstrumentAt`), which lets one microphone serve a soprano and then an alto. The together runtime lives in its own screen module, and `playScreen.ts` only gains the picker.

**Tech Stack:** Existing (Vite 8, TypeScript 7, Vitest 5, Playwright, Web Audio, Canvas). No new dependency.

**Spec:** [docs/plans/2026-12-01-multiplayer-design.md](2026-12-01-multiplayer-design.md) and [second-harmony design](2026-12-01-second-harmony-design.md) (one feature: a song with 2+ parts, each part played by a person or by the app). Directive: [.claude/rules/closed-loop.md](../../.claude/rules/closed-loop.md). Background: [polyphonic detection research](../research/2026-11-30-polyphonic-detection-research.md) sections 4–6, the `recorder-audio` and `design-decisions` skills.

## Global Constraints

- **Order.** Tasks 1–5 (Take turns, Team), then 6–8 (Duet), then 10–12 (second harmony). Tasks 10–12 do not depend on the Duet spike: the harmony generator (Task 7 Step 1 and `harmonyParts`) is built even when Task 6 sets `DUET_MAX_PARTS` to 0. Play along at the player's speed ([plan](2026-12-01-play-along-follow.md)) ships first; together modes and the second-harmony mode use a fixed tempo in v1.
- **Was:** This plan starts after progression merges. If `statsOfRun` (`src/game/runStats.ts`), `recordSkillRun` (store) and `playOffline` (`tests/helpers/playOffline.ts`) exist then, reuse them. Never write a second stats builder.
- Player limits per mode (spec Goal 1): Take turns 2–6. Team: any number. The stored list holds at most `MAX_PLAYERS = 6`, and more people can join a Team without an entry. Duet: 2 to `DUET_MAX_PARTS`, which the Task 6 gap table sets (2, 3 or 4, or 0 when 2 fails).
- Layout (spec Goal 2): side-by-side columns while each is ≥ 90 px. Narrower than that (4 or more players at 360 px), Take turns shows one column in the active player's colour with a badge strip, and the next player's badge pulses during the count-in.
- Feature ids: `playTogether` default **on**, `duetParts` default **off** until Tasks 6 and 7 pass, `secondHarmony` default **on** in headphones mode, speaker mode only if Task 10 passes. Off → no picker, no players sheet, no trace.
- Together modes are Play along only (timed). Drums and the march click are off. A count-in click plays before each handover.
- Each player gets their own grades, stars and combo. No screen compares players: no "who won", no score side by side, no rank. Team shows one score labelled "Team".
- A correct note is never marked wrong because another player covered it. Under doubt the note counts as hit. A miss from silence stays a miss.
- Storage: each player's together runs go under their own key per song and level. Player 1 is the phone owner, and their recorder is `settings.instrument`. Solo runs, mastery, weekly, goals, phrase flags and the latency setting stay player 1's solo data. Only player 1's Take-turns phrases write run stats (and skill evidence through `recordSkillRun`). Team and Duet write none.
- Player colours use hues 35–299 (never red). English UI strings in `src/i18n/en.ts`. 360 px portrait. `en.ts` and `style.css` are shared, so UI tasks (4, 5, 8) run one at a time (project-ops).
- Store changes are additive. An old `flute-hero.v1` blob loads unchanged. A malformed `players` or `togetherRuns` slice loads as defaults.

## Review Focus

1. **More players than phrases.** Six players on a 3-phrase song: every player still gets at least one phrase (the song repeats from the top). Task 2.
2. **A late note at a handover belongs to its owner.** Player 1's last note 380 ms late resolves as player 1's Close. Player 2 gets no wrong mark from it. Task 2.
3. **Unison beating.** Two sopranos 10 cents apart with ±20 ms jitter beat at about 5 Hz. The dip rule must not turn the beats into wrong marks. Task 3.
4. **Solo stays solo.** With `playTogether` off, the setup screen equals today's. A guest's run never changes player 1's solo leaderboard, mastery, weekly chart, goals or note stats. Tasks 1, 4 and 5.
5. **The app's own melody is not the player.** In second harmony with the speaker, the melody alone (player silent) scores 0 notes and the follow-up silence is a miss, not a hit. Task 10.
6. **Mixed recorders.** A soprano and an alto take turns. The microphone switches to the alto's YIN range and written offset for the alto's phrases, and both players' notes are found. Task 2.

---

### Task 1: Players, features and per-player run storage

**Files:** Modify `src/features.ts` (+ `tests/features.test.ts`), `src/storage/store.ts` (+ `tests/storage/store.test.ts`), `src/song/instruments.ts` (+ test), `src/i18n/en.ts`.

**Interfaces:**
- `FeatureId` gains `'playTogether'` (default true) and `'duetParts'` (default false).
- `type Player = { id: string; initial: string; hue: number; instrument: InstrumentId }`. `export const MAX_PLAYERS = 6`. `export const PLAYER_HUES: number[]`, six hues within 35–299.
- Players (built as `getPlayers()`/`setPlayers()` on the store, not a `Settings` field — ruling 2026-12-01): 1 to 6 entries. `players[0].id === 'me'`, and its `instrument` always reads and writes `settings.instrument`. Default `[{ id: 'me', initial: 'A', hue: PLAYER_HUES[0], instrument: settings.instrument }]`. Guest ids are generated (`'p-' + 6 base-36 chars`) when added, so a renamed initial keeps its runs.
- Store: `getPlayers(): Player[]`, `setPlayers(players: Player[]): void` (validates, keeps `'me'` first, caps at `MAX_PLAYERS`). When `instruments` is off, `getPlayers` reports every instrument as `'soprano'`, as `currentInstrument` does.
- Store slice `togetherRuns: Record<string, Run[]>`, key `${songId}:${level}:${playerId}`, playerId `'team'` for Team. `recordTogetherRun(songId: string, level: Level, playerId: string, run: Run): { rank: number | null }` reuses `insertRun` and `TOP_N`. `getTogetherRuns(songId, level, playerId): Run[]`. It never touches `runs`, `mastery` or `weekly`.
- `fitOctaves(song: Song, inst: Instrument): { song: Song; shift: number }` in `instruments.ts`: `fitSong` restricted to the instrument's shifts that are multiples of 12, so every player stays in the song's key.

- [x] Step 1: failing tests: both feature ids registered with the defaults above; `getPlayers()` on an empty store is the default; `setPlayers` with 8 entries keeps 6; `setPlayers` without `'me'` first restores it first; changing `settings.instrument` changes `getPlayers()[0].instrument`; a malformed `players` value (string, entries with an unknown instrument or hue 0) loads as the default; `recordTogetherRun` for `'p-abc123'` leaves `getRuns`, `getMastery` and `getWeekly` of the song unchanged; a v1 blob without the new slices loads unchanged; `fitOctaves` on a song with notes 60–64 for alto returns shift 12, never 7 or −5.
- [x] Step 2: run `npx vitest run tests/features.test.ts tests/storage` — FAIL.
- [x] Step 3: implement. Step 4: `npm run gate` — exit 0.
- [x] Step 5: Commit `feat: player list, together features and per-player run storage`.

### Task 2: Turn planner, `TurnsSession` and its closed loop

**Files:** Create `src/game/turns.ts`, `tests/game/turns.test.ts`, `tests/helpers/playTogetherOffline.ts`, `tests/loop/together.loop.test.ts`; Modify `src/audio/analyse.ts`, `src/audio/mic.ts`, `tests/helpers/offline.ts`, `tests/helpers/virtualPlayer.ts`.

**Interfaces:**
- `type InstrumentAt = Instrument | ((t: number) => Instrument)` in `analyse.ts`. `openMic(inst: InstrumentAt = SOPRANO)` and `runOffline(audio, sampleRate, hop?, inst?: InstrumentAt, mask?)` resolve it per frame with the frame time.
- `countInBars(song: Song, tempo: number): number` — the smallest whole number of bars lasting ≥ 1.2 s at `song.bpm × tempo`. This keeps the routing boundary at the count-in midpoint ≥ 0.6 s after a phrase end, beyond `CLOSE_S` (0.4 s).
- `type TurnsPlan = { song: Song; owner: number[]; segments: { player: number; fromBeat: number; toBeat: number }[]; handovers: number[] }` — `song` is the input with `countInBars` empty bars inserted before each handover (later beats shifted), `owner[i]` is the player of `song.notes[i]`, `segments` tile the timeline with boundaries at count-in midpoints, `handovers` are count-in start beats.
- `turnsPlan(song: Song, players: number, tempo: number): TurnsPlan` — phrases from `splitPhrases(song)`. Phrase i goes to player i mod N. When N exceeds the phrase count, the song repeats from the top (with a count-in) until every player has played at least one phrase.
- `playerSong(plan: TurnsPlan, player: number, inst: Instrument): { song: Song; indices: number[] }` — that player's notes (beats kept), shifted by `fitOctaves(plan.song, inst).shift`. `indices` map back into `plan.song.notes`.
- `barsUntilTurn(plan: TurnsPlan, player: number, beat: number): number | null` — whole bars until the player's next phrase starts, null when they have none left. Drives "Your turn in 2 bars".
- `class TurnsSession { constructor(plan: TurnsPlan, insts: Instrument[], tempo: number, opts: PlayAlongOptions, t0: number); instrumentAt(t: number): Instrument; activePlayer(t: number): number; push(f: AnalysedFrame): { player: number; j: GradedJudgement }[]; tick(t: number): { player: number; missed: number[] }[]; done(t: number): boolean; summaries(): RunSummary[] }` — `t` is frame-clock seconds and `t0` the clock time of beat 0. One `NoteTracker` (`range: insts[k].range`) and one `PlayAlong` (over `playerSong(...).song`) per player. A frame goes only to the tracker of the segment that contains it. Judgement indices are per player (map with `indices`).
- `virtualPlayer.ts`: `PerformanceOpts` gains `harmonics?: number[]` (default `[1, 0.3, 0.15]`) and `gainDb?: number` (default 0). `mixParts(bufs: Float32Array[]): Float32Array` sums and pads to the longest. `TIMBRES: Record<'sopranoA' | 'sopranoB' | 'alto' | 'tenor', number[]>`, the alto and soprano values taken from `src/poly/simulate.ts` `TIMBRE`.
- `playTurnsOffline(song: Song, insts: Instrument[], audio: Float32Array, sampleRate: number, level: Level): RunSummary[]` — `runOffline` with `session.instrumentAt`, then `TurnsSession` with `t0 = LEAD_S`. Test helper only.

- [x] Step 1: failing unit tests (`tests/game/turns.test.ts`): `countInBars` gives 1 bar for 4/4 at 90 bpm and 2 bars for 2/4 at 168 bpm; `turnsPlan` on `fairy-dance` with 2 players alternates owners phrase by phrase and adds `countInBars` bars per handover; 6 players on a song with 3 phrases gives every player ≥ 1 phrase; `segments` cover [0, end) without gaps; `barsUntilTurn` is 2 two bars before the player's phrase and null after their last phrase; `instrumentAt` returns the alto's instrument inside the alto's segments.
- [x] Step 2: failing closed-loop tests (`tests/loop/together.loop.test.ts`, songs `vysjnij-volotjok`, `fairy-dance`, `skye-boat-song`, `farandole`). Each player's notes are rendered with `renderPerformance(playerSong(...).song, { instrument, harmonics, seed })` and summed with `mixParts`:
  - `turns clean, 2 sopranos`: every player 100 % first-try, 3 stars, 0 wrong judgements.
  - `turns clean, soprano + alto + soprano` and `turns clean, 6 players (soprano/alto/tenor mix)`: same assertions.
  - `turns wrong notes stay with their player`: `wrongAt` on 3 of player 2's notes → player 1's summary equals the clean run, player 2 has exactly 3 fewer first-try notes.
  - `turns late note at handover`: player 1's last note of phrase A 380 ms late (progression's per-note `shiftMs` option in `virtualPlayer.ts`; if it is absent, add `shiftMsAt?: Record<number, number>`) → player 1 grade `'close'` on it, player 2 has 0 wrong judgements.
  - Print one row per case: player, notes, hit, wrong, missed, onset lag p50/p95.
- [x] Step 3: run `npx vitest run tests/game/turns.test.ts tests/loop/together.loop.test.ts` — FAIL.
- [x] Step 4: implement. Prove the routing is exercised: make `activePlayer` always return 0 (copy first, `cp src/game/turns.ts /tmp/turns.ts.bak`), confirm `turns wrong notes stay with their player` fails, restore from the copy.
- [x] Step 5: `npm run gate` — exit 0. Paste the table into the task report.
- [x] Step 6: Commit `feat: take-turns planner and per-player session with closed loop`.

### Task 3: `TeamSession` and its closed loop

**Files:** Create `src/game/team.ts`, `tests/game/team.test.ts`; Modify `src/game/playalong.ts`, `src/game/grading.ts` (`PlayAlongOptions`), `tests/game/grading.test.ts` or `game.test.ts`, `tests/helpers/playTogetherOffline.ts`, `tests/loop/together.loop.test.ts`.

**Interfaces:**
- `PlayAlongOptions` gains `octaveFold?: boolean` (default false). When true, `PlayAlong.onEvent` measures pitch distance modulo 12 (distance 0 when pitch classes match, else the smaller of the two directions), so a tenor or soprano an octave off still hits.
- `teamInstrument(insts: Instrument[]): Instrument` — `fmin` = min, `fmax` = max, `range` = union, `writtenOffset` and `fingering` of `insts[0]`.
- `class TeamSession { constructor(song: Song, insts: Instrument[], tempo: number, opts: PlayAlongOptions, t0: number); readonly instrument: Instrument; push(f: AnalysedFrame): GradedJudgement[]; tick(t: number): number[]; done(t: number): boolean; summary(): RunSummary }` — one tracker (`range: instrument.range`) and one `PlayAlong` with `octaveFold: true` over player 1's fitted song.
- `playTeamOffline(song, insts, audio, sampleRate, level): RunSummary`.

- [x] Step 1: failing tests: `octaveFold` on → an onset 12 semitones above the expected note is a hit, and off → it is not; a neighbour 1 semitone off stays Close with fold on; `teamInstrument([SOPRANO, TENOR])` has `fmin` 240 and `fmax` 2600. Closed loop (same 4 songs): `team 2 sopranos detuned` (+10 cents on one, `jitterMs` 20, different seeds and timbres), `team soprano + tenor`, `team soprano + alto` (alto at `fitOctaves`), `team 6 players` (summed, each with its own seed). Assert for each case: ≥ 95 % of notes first-try, 0 missed notes, at most 1 wrong judgement per song. Print a row per case.
- [x] Step 2: run — FAIL. Step 3: implement.
- [x] Step 4: if `team 2 sopranos detuned` fails, find the cause (systematic-debugging) before changing anything. Do not loosen the bar. Record the cause and the fix in the task report. Prove `octaveFold` is exercised: turn it off in `TeamSession` (copy first), confirm `team soprano + tenor` fails, restore from the copy.
- [x] Step 5: `npm run gate` — exit 0. Commit `feat: team session with octave-tolerant judging and closed loop`.

### Task 4: Mode picker, players sheet and the column layout

**Files:** Create `src/ui/playersSheet.ts`, `src/ui/togetherLayout.ts`, `tests/ui/togetherLayout.test.ts`; Modify `src/ui/playScreen.ts` (picker only), `src/ui/lanes.ts`, `src/i18n/en.ts`, `src/style.css`.

**Interfaces:**
- `Together` is not persisted and not in the route. The picker shows Solo, Take turns and Team when `playTogether` is on, and Duet as well when `duetParts` is on and `DUET_MAX_PARTS ≥ 2`. Choosing a non-solo mode hides Practice and the march-click row, and Start opens the together screen (Task 5).
- `maxPlayers(t: Together, duetMax: number): number` — turns 6, team `Infinity`, duet `duetMax`, solo 1. The players sheet disables "Add player" at the limit and shows `en.togetherLimit(n)`.
- `columnLayout(players: number, widthPx: number): { kind: 'columns'; width: number } | { kind: 'badges' }` — columns while `(widthPx − 32) / players ≥ 90`, else badges. 360 px: 1–3 players → columns, 4–6 → badges.
- `type Together = 'solo' | 'turns' | 'team' | 'duet'` is exported from `togetherLayout.ts`.
- `compactLabels(labels: string[]): string[]` in `lanes.ts` (pure): the note letter and accidental only, octave primes dropped. `LaneView` constructor gains `opts?: { compact?: boolean; tintHue?: number }`. `compact` draws `compactLabels` in a smaller label band. `tintHue` draws the column frame in the player's colour.
- Players sheet: one row per player (initial input, one character; colour swatch; recorder segmented control when `instruments` is on), add and remove (never player 1). Test ids `players-open`, `player-add`, `player-remove-<i>`, `player-initial-<i>`, `player-instrument-<i>-<id>`, `together-<solo|turns|team|duet>`.

- [x] Step 1: failing tests: `columnLayout(3, 360)` → columns of 109.3 px, `columnLayout(4, 360)` → badges, `columnLayout(4, 800)` → columns; `maxPlayers('turns', 3)` = 6 and `maxPlayers('duet', 3)` = 3; `compactLabels(['C', 'C♯', 'C′'])` → `['C', 'C♯', 'C']`.
- [x] Step 2: FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0 (existing e2e unchanged: the picker defaults to Solo).
- [x] Step 5: browser check at 360×740: the picker, the sheet with 3 players (soprano, alto, soprano), and the sheet at 6 players with "Add player" disabled. Screenshot both.
- [x] Step 6: Commit `feat: play-together picker, players sheet and column layout`.

### Task 5: Together screen, end screen and e2e for Take turns and Team

**Files:** Create `src/ui/togetherScreen.ts`, `src/ui/togetherEnd.ts`, `e2e/together.spec.ts`; Modify `src/ui/playScreen.ts` (Start hands over to `renderTogetherScreen`), `src/audio/synth.ts` only if the count-in needs a bar-only entry, `e2e/make-wav.ts`, `playwright.config.ts`, `src/i18n/en.ts`, `src/style.css`.

**Interfaces:**
- `renderTogetherScreen(root: HTMLElement, store: Store, song: Song, together: Exclude<Together, 'solo'>, level: Level, tempo: number): () => void` — `song` is player 1's effective song (key shift applied, `effectiveSong`). Opens the mic with `openMic(session.instrumentAt)` (Take turns) or `openMic(session.instrument)` (Team). Holds the wake lock and counts practice seconds as `playScreen` does. Plays the count-in with `playMarchClick(bpm × tempo, countInBars × barLength, barLength(timeSig), undefined, leadS)` (default level −18 dB) at each handover.
- Take turns: `columnLayout` columns → one canvas and `LaneView` per player over `playerSong(...).song`, `compact` at 3 columns, the inactive columns dimmed with `turn-countdown-<i>` showing `en.yourTurnIn(bars)`. Badges → one `LaneView` over `plan.song`, tinted by the active player's hue, badges `player-badge-<i>` and the next badge pulsing during the count-in. Each column shows its player's own combo. No score figure is shown on the together screen.
- Team: one `LaneView`, one combo, labelled `en.team`.
- At the end: `store.recordTogetherRun` per player (Team: `'team'`). Player 1's Take-turns notes build run stats with `statsOfRun` over player 1's `playerSong` (the first note of each phrase gets `prevMidi: null`) and record with `addRunStats` and `recordSkillRun`. The latency setting moves by `latencyAfterRun` over all players' `dts` in Take turns only.
- `renderTogetherEnd(root, o: { song: Song; together: 'turns' | 'team' | 'duet'; players: Player[]; summaries: RunSummary[]; onAgain(): void })` — one block per player with initial, colour and `starRow(stars)`, visually hidden `player-stars-<i>`. Team: one block labelled `en.team`, test id `team-stars`. No score, no rank, no ordering by result (players keep list order).
- `make-wav.ts` writes `<id>-turns.wav` (2 players, `TIMBRES.sopranoA` and `sopranoB`, `turnsPlan` at 100 % tempo) and `<id>-team.wav` (2 sopranos, +10 cents, jitter 20 ms), padded as `<id>-goal.wav` is. Playwright projects `together` and `team`, each with its own `testMatch`. The default projects ignore `together.spec.ts`.

- [x] Step 1: e2e tests: (a) project `together`: 2 players, Take turns, Easy → `player-stars-0` and `player-stars-1` each ≥ 2, and `turn-countdown-1` was visible during phrase A; (b) project `team`: Team → `team-stars` ≥ 2; (c) project `clean`: with `playTogether` off, `together-turns` and `players-open` are absent; (d) project `clean`: after a Take-turns run, `localStorage` `runs` for the song is unchanged (solo leaderboard untouched).
- [x] Step 2: `npm run gate` — FAIL on the new specs.
- [x] Step 3: implement. Step 4: `npm run gate` — exit 0, paste the e2e count. Prove (a) reaches its path: route every frame to player 0 in `TurnsSession` (copy first), confirm (a) fails, restore from the copy.
- [x] Step 5: browser check at 360×740 with 2, 3 and 4 players (columns, compact columns, badges). Screenshot each.
- [x] Step 6: Commit `feat: together screen and end screen for take turns and team`.

### Task 6: Duet spike — score-informed judge and the synthetic gap table

**Files:** Create `src/duet/collision.ts`, `src/duet/duetConfig.ts`, `src/duet/judge.ts`, `tests/duet/judge.test.ts`, `tests/loop/duet.loop.test.ts`; Modify `src/poly/verify.ts` (import `isCollision`), `tests/helpers/offline.ts`.

**Method.** The judge runs on what the app will give it: a 4096-sample buffer per animation frame (hop 800 at 48 kHz). Presence is harmonic-sum salience at each expected f0. The onset is a narrowband envelope over the newest 1024 samples at the expected f0 (research section 4). It reuses `goertzelAmp` and `hannResponse` from `src/poly/dsp.ts`. No calibration step.

**Interfaces:**
- `isCollision(a: number, b: number): boolean` (sounding MIDI) moved unchanged from `src/poly/verify.ts`: unison, octave, twelfth, two octaves, and seconds below 400 Hz.
- `type PartNote = { part: number; index: number; sounding: number; t: number; dur: number }` (`t` in song seconds).
- `type NoteVerdict = { part: number; index: number; verdict: 'hit' | 'wrong' | 'missed'; byRule: 'collision' | null; onsetT: number | null }`. `'wrong'` only when salience at the expected f0 stays below threshold for the whole window, the level gate shows sound, and no collision applies with any other part's sounding note (research section 5, anti-goal rules).
- `class DuetJudge { constructor(notes: PartNote[], sampleRate: number); push(buf: Float32Array, songTime: number): NoteVerdict[] }` — returns each note's verdict once, when its window closes (note time + 0.4 s).
- `duetConfig.ts`: thresholds (start from `PRESENT_DB = −20` in `verify.ts`), `FRAME_N = 4096`, `ONSET_N = 1024`, and `DUET_MAX_PARTS`.
- `slideBuffers(audio: Float32Array, sampleRate: number, window: number, hop: number): { buf: Float32Array; t: number }[]` in `tests/helpers/offline.ts`.

- [x] Step 1: failing unit tests: `isCollision` table (0, 12, 19, 24 → true; 7 → false; 2 at 380 Hz → true; 2 at 600 Hz → false); a pure two-tone buffer gives `'hit'` for both expected notes; a buffer missing one expected note while the other sounds gives `'wrong'` for it; silence gives `'missed'`; a unison note pair gives `'hit'` with `byRule: 'collision'` when one player is silent.
- [x] Step 2: write `tests/loop/duet.loop.test.ts`. Players and timbres: 2 parts soprano + alto; 3 parts soprano, soprano, alto; 4 parts soprano, soprano, alto, tenor. Each part rendered with `renderPerformance` (`harmonics` from `TIMBRES`, `jitterMs` 20, `centsOffset` uniform ±10 by seed) and mixed with `mixParts`. Material: 2 parts → every interval 0–19 semitones, each held 1 beat at 90 bpm, both directions, and a scripted crossing. 3 and 4 parts → triads and seventh chords in root position and inversions, plus 40 seeded random chords within the instruments' ranges. Gaps: one part at 0, −6, −12 or −20 dB against the others at 0 dB, rotating which part is quiet. A second pass adds scripted wrong notes (semitone and whole tone, 10 per part).
- [x] Step 3: the test prints one row per (parts, gap, quiet part): notes, collision notes, non-collision hit %, correct notes judged `'wrong'`, missed, wrong-note flag % (wrong pass), onset error p50/p95 ms, µs per frame mean/p95. `passes(n)` is true when, for every gap down to −12 dB and every quiet part, non-collision hits are ≥ 95 % and correct notes judged `'wrong'` are 0 (the spec bar). The test asserts `DUET_MAX_PARTS` equals the largest n in 2, 3, 4 such that `passes(k)` holds for every k ≤ n, or 0.
- [x] Step 4: tune thresholds against the table. Record each tried value and its rows in a comment in `duetConfig.ts`. Never change the bar. Prove the test reaches the judge: stub `isCollision` to return false (copy first), confirm collision rows change to `'wrong'` or missed, restore from the copy.
- [x] Step 5: set `DUET_MAX_PARTS` from the table. **If it is 0, stop here for Duet:** Task 8 is not built, `duetParts` stays off and the Duet button never shows. Task 7 still builds `harmonyParts` (Step 1 only), because Tasks 10–12 need it. Record the table and the fallback (research B3: call-and-response, which Take turns already is) in Task 9, then mark Task 8 and Task 7's `DuetSession` steps `- [x] not built: spike failed (table in recorder-audio)`.
- [x] Step 6: `npm run gate` — exit 0. Commit `test: duet judge and synthetic gap table for 2, 3 and 4 parts`.

### Task 7: Harmony generator, `DuetSession` and the song closed loop

**Files:** Create `src/duet/harmony.ts`, `src/duet/session.ts`, `tests/duet/harmony.test.ts`, `tests/loop/duet.songs.loop.test.ts`; Modify `tests/helpers/playTogetherOffline.ts`.

**Interfaces:**
- `harmonyParts(song: Song, parts: number): Song[]` — `parts` 2 to `max(2, DUET_MAX_PARTS)`: second harmony needs 2 parts even when Duet fails. Index 0 is the melody unchanged. Part 2 is diatonic a third below (a sixth below where the third would leave the recorder's range, second-harmony design), part 3 a sixth below, both in the melody's rhythm. Part 4 is the builder's choice. Constraint: at every scored note onset, no two parts form a unison, octave or twelfth (written pitch, any pair). All notes in 60–86 and `isValidSong` passes.
- `class DuetSession { constructor(parts: Song[], insts: Instrument[], tempo: number, opts: PlayAlongOptions, t0: number); push(buf: Float32Array, sampleRate: number, t: number): { part: number; j: GradedJudgement }[]; tick(t: number): { part: number; missed: number[] }[]; done(t: number): boolean; summaries(): RunSummary[] }` — each part fitted with `fitOctaves` to its player's instrument, sounding = written − `writtenOffset`. Verdicts become judgements with `gradeTiming`, `POINTS`, one `Combo` per part, `masteryOf`, `Tally`. A collision-credited note takes the onset time of the nearest mix onset within ±250 ms, else the note time.
- `playDuetOffline(parts, insts, audio, sampleRate, level): RunSummary[]`.

- [x] Step 1: failing tests: `harmonyParts` on all library songs for each allowed part count → 0 unison, octave or twelfth at onsets, every part valid; part 2 of a C-major scale is the scale a third below. Closed loop (4 songs × part counts 2 to `DUET_MAX_PARTS`, quiet part at −6 dB): non-collision hits ≥ 95 % and 0 correct notes judged wrong for each part; `duet swapped parts` (player 1 plays part 2 and player 2 plays part 1, instruments swapped) gives the same per-part first-try counts as the unswapped run.
- [x] Step 2: FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0, paste the table.
- [x] Step 5: Commit `feat: duet harmony parts and session with song closed loop`.

### Task 8: Duet on the together screen, e2e and the default

**Files:** Modify `src/audio/mic.ts`, `src/ui/togetherScreen.ts`, `src/ui/playScreen.ts` (Duet button), `src/features.ts` (+ test), `e2e/make-wav.ts`, `playwright.config.ts`, `e2e/together.spec.ts`, `src/i18n/en.ts`.

**Interfaces:**
- `Mic.buffers(fftSize: 4096, cb: (buf: Float32Array, sampleRate: number, t: number) => void): () => void` — a second `AnalyserNode` (`smoothingTimeConstant` 0) on the same source. The 2048 analyser and `analyseFrame` stay as they are.
- Duet on the together screen: N columns (one per part, `compact` at 3, still columns at 4 parts even under 90 px, because every player plays at once), each with its player's combo. The players sheet caps players at `DUET_MAX_PARTS`.
- `duetParts` default flips to true in this task, because Tasks 6 and 7 passed.
- `make-wav.ts` writes `<id>-duet.wav`: 2 parts from `harmonyParts`, soprano and alto, the alto at −6 dB. Playwright project `duet`.

- [x] Step 1: e2e: project `duet`, 2 players, Duet → `player-stars-0` and `player-stars-1` each ≥ 2. Project `clean`: with `duetParts` off, `together-duet` is absent. Unit: `duetParts` default true.
- [x] Step 2: FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0, paste the e2e count. Prove the e2e reaches the judge: drop part 2 from the WAV (copy `make-wav.ts` first), confirm `player-stars-1` falls below 2, restore from the copy.
- [x] Step 5: browser check at 360×740 with 2 and `DUET_MAX_PARTS` players. Screenshot.
- [x] Step 6: Commit `feat: duet parts on the together screen`.

### Task 10: Second harmony — the app plays the melody, speaker gap table

**Files:** Create `src/harmony/melodyVoice.ts`, `src/harmony/harmonyConfig.ts`, `tests/loop/harmony.speaker.loop.test.ts`; Modify `src/audio/analyse.ts` (an optional `exclude` pitch), `tests/helpers/offline.ts`.

**Interfaces:**
- `playMelody(song: Song, tempo: number, writtenOffset: number, opts: { level: number; timbre: 'triangle-soft' }): { stop(): void; t0: number }`: the melody in a non-recorder timbre (soft triangle with a fast decay), through the same output path as `playSong`.
- `analyseFrame(..., exclude?: { midi: number; cents: 50 })`: frames whose detected pitch lies within ±50 cents of the sounding melody note are reported as silent for the player's tracker. The YIN search is narrowed to ±3 semitones around the expected harmony note.
- `harmonyConfig.ts`: `SPEAKER_MELODY_DB` (the loudest level that passes, or `null` → headphones only), `SPEAKER_DELAYS_MS = [0, 40, 80]`.

- [x] Step 1: failing loop test. The virtual player renders part 2 from `harmonyParts(song, 2)` for 4 library songs. The melody is rendered in the `melodyVoice` timbre at −20, −10, −6 and 0 dB against the player, with delays 0, 40 and 80 ms. The mix runs through the real `analyseFrame` → `NoteTracker` → `PlayAlong` path. The test prints missed, extra and wrong per cell, and asserts that `SPEAKER_MELODY_DB` equals the loudest level with 0 missed and 0 wrong at every delay. Guard: the melody alone (player silent) scores 0 hits.
- [x] Step 2: FAIL. Step 3: implement. Step 4: tune against the table, and record the values tried in `harmonyConfig.ts`. Prove the test reaches the exclusion: remove `exclude` (copy first), confirm the melody-alone row scores hits, restore from the copy.
- [x] Step 5: `npm run gate` — exit 0. Commit `test: second harmony speaker gap table`.

### Task 11: Second harmony mode — learn a song's second part

**Files:** Create `src/ui/harmonySetup.ts`; Modify `src/ui/playScreen.ts` (a "Second part" choice beside the modes, Play along only), `src/features.ts` (+ test), `src/storage/store.ts` (harmony runs under `${songId}:${level}:harmony`, never in `runs`), `src/i18n/en.ts`, `e2e/make-wav.ts`, `playwright.config.ts`, `e2e/harmony.spec.ts`.

**Interfaces:**
- The lanes show part 2. The staff shows both parts, with the melody dimmed. Listen plays both parts.
- Output: "Phone speaker" is offered only when `SPEAKER_MELODY_DB` is not null. "Headphones" is always offered and is the default. With headphones the melody plays at full level and `exclude` stays on.
- The player's grades, stars and combo are those of part 2. Solo runs, mastery and skill evidence are not touched.

- [x] Step 1: e2e project `harmony`: `make-wav.ts` writes `<id>-harmony.wav`, part 2 played by the virtual player with no melody, because the app's melody comes from the page. Easy → `stars` ≥ 2. Project `clean`: with `secondHarmony` off, `mode-harmony` is absent.
- [x] Step 2: FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0, paste the e2e count. Prove the e2e reaches part 2: point the lanes at part 1 (copy first), confirm stars fall below 2, restore.
- [x] Step 5: browser check at 360×740: lanes, both staves, the output choice. Screenshot. Commit `feat: second harmony mode`.

### Task 12: The ear ladder H1–H4 and free-harmony scoring

**Files:** Create `src/harmony/freeScore.ts`, `src/harmony/ladder.ts`, `src/ui/harmonyLadder.ts`, `tests/harmony/freeScore.test.ts`, `tests/loop/harmony.free.loop.test.ts`; Modify `src/progress/skills.ts` (nodes H1–H4 in the ear branch), `src/i18n/en.ts`.

**Interfaces:**
- Ladder: **H1** *Hear it*, melody and harmony both play and the player plays the harmony with lanes. **H2** *Drone*, the melody plays over a held note and the player holds a third or sixth below. **H3** *Parallel thirds*, the lanes show only each phrase's first note. **H4** *Free harmony*, no lanes. Each step unlocks from evidence: ≥ 85 % over the last 20 notes, on 2 dates. This is the same rule as the progression skills.
- `freeScore(melodyMidi: number, playedMidi: number, chordTones: number[]): 'hit' | 'clash' | 'none'`. Hit means a third, sixth, fifth or octave below the sounding melody note, or a chord tone of the phrase's implied chord (`impliedChord(phrase)`: the builder picks a triad that covers the most melody notes on strong beats). Clash means a semitone or tritone against the melody. A clash is never shown as Wrong. It only does not score (anti-goal: a consonant note is never marked wrong).

- [x] Step 1: failing tests. Each accepted interval scores `hit`. A semitone gives `clash`. The melody alone gives 0 hits. Closed loop: the virtual player renders a free harmony (thirds below with 20 % sixths, seeded) to 3 songs → ≥ 90 % hits, 0 notes graded Wrong. A rendered all-semitone part → < 10 % hits.
- [x] Step 2: FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0, paste the loop numbers.
- [x] Step 5: Commit `feat: second harmony ear ladder`.

### Task 9: Docs, skills, roadmap and the human checks (run last, after Task 12)

**Files:** Modify `README.md`, `docs/ROADMAP.md`, `.claude/skills/recorder-audio/SKILL.md`, `.claude/skills/design-decisions/SKILL.md`, `docs/runbooks/poly-test.md` (if the D1/D2 takes change).

- [x] Step 1: README: Play together (modes, player limits, where the players sheet is). ROADMAP: move this plan to shipped on close-out.
- [x] Step 2: `recorder-audio`: `InstrumentAt` and the per-frame instrument switch, `countInBars` and the 0.6 s routing margin, the Team octave fold and its closed-loop rows, the Duet gap table from Task 6 with `DUET_MAX_PARTS`, the thresholds tried, and µs per frame.
- [x] Step 3: `design-decisions`: every ruling in this plan's report as decision, why, cost if wrong (player 1 = phone owner; guests write no stats; together runs in their own slice; octave-only fit; song repeats when players exceed phrases; count-in rule; collision onset rule; Duet 4 parts keep columns; no calibration in v1). Rejected: two phones synced (from the spec), a shared leaderboard.
- [x] Step 4: `npm run gate` and `python3 scripts/check_context_budget.py` — both exit 0.
- [x] Step 5: Commit `docs: play together`.
- [x] Step 6: MANUAL (parent), into the tracker: play a generated second part to one known song, first with the phone speaker (if offered) and then with headphones, and climb H1–H2 on a familiar song. Covered without a human: Tasks 10 and 12 closed loops.
- [x] Step 7: MANUAL (kids), into the follow-up tracker under "With the kids": two children, two sopranos, one phone on the table, Take turns and Team on one song each; the alto with a soprano in Take turns; Duet on each phone if it shipped; the poly-test takes D1 and D2 (`docs/runbooks/poly-test.md`). Record phone model, stars per player, and any note marked wrong that was played correctly. Covered without a human: Tasks 2, 3, 6 and 7 closed loops. Then run `close-out` in the same session as the merge (project-ops), archiving this plan with both design specs.


## Close-out (2026-12-01)

All tasks done; DUET_MAX_PARTS = 4, SPEAKER_MELODY_DB = −20. `E2E_PORT=4177 npm run gate` on
`feat/play-together` (main merged in), exit 0:

```
 Test Files  94 passed (94)
      Tests  1492 passed | 2 skipped (1494)
  72 passed (3.1m)
```

Measured numbers: `.claude/skills/recorder-audio/reference/play-together.md`. Rulings:
`design-decisions`. Human checks (Task 9 Steps 6–7) are in the tracker's Follow-ups sheet.

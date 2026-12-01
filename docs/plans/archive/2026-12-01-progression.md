# Progression (Path and Explorer) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A child who picks "Follow the path" sees 13 stations from B A G to syncopation, finds the stations they already play stamped, and knows what to learn next. The parent who picks "Explore" takes a 3-minute check and gets 3 challenge cards aimed at the gaps behind the songs they play by ear. Both can play phrases back by ear in Ear mode. A player who skips the welcome keeps today's app.

**Scope:** In: feature id `progression`, `settings.persona`, the welcome, the 31-node skill map and evidence, the slur detector and the `listened` flag, 13 stations with credit and backfill, generated skill exercises, PD tunes for empty stations from opened sources, Ear mode (echo items), the Explorer placement check and challenge cards, Path and Explorer screens, closed-loop tests per node, e2e, docs and skills. Out: profiles or "Who's playing?", a fingering question (baroque only), locks of any kind, Ear tasks other than echo ("find the first note", "fix the wrong note", "transpose by ear"), evidence on alto and tenor, German fingering.

**Verification:** `npm run gate` exits 0 (typecheck, unit, build, e2e). CI runs the same command plus `python3 scripts/check_context_budget.py`. The closed loop runs without a human: per skill node, a virtual-player render with the skill and one without it move the evidence to mastered and not mastered (gap table printed); scripted placement checks played by the virtual player place 3 player models at known stations; an e2e drives Path station 1 → 2 through Chromium's fake mic. Human check later: the children's first Path launch on their phones (stamps match what they play) and the parent's placement.

**Prerequisites:** The drills-and-tone plan ([plan](2026-12-01-drills-and-tone.md), branch `feat/drills-tone`) is merged to `main` in full: feature registry, virtual player and `runOffline`, tone, `NoteStat` and `pickWeakness`, `makeDrill`, and the play screen that writes `addRunStats`. Check: `git log main --oneline | grep -E "feature registry|virtual player|note stats|drill generators|tone rings"` prints 5 lines. Branch the worktree from that `main`. Task 5 needs web access to IMSLP, Mutopia and FolkWiki. **Optional:** if the instruments plan is merged, Task 1 reads `settings.instrument`. If the goals plan is merged, Task 5 extends its `LIBRARY_SOURCES` and Task 1 uses `effectiveSong`. Neither is required. Check with `ls src/song/instruments.ts src/game/transpose.ts`.

**Architecture:** Pure modules for every rule: `src/progress/skills.ts` (map and hit rules), `evidence.ts` (mastery), `stations.ts` (placement, credit, backfill, exercises), `echo.ts` (items and staircase), `placement.ts` (the check), `cards.ts` (gaps). The app and the offline harness build `NoteStat` with one function (`src/game/runStats.ts`) and record evidence with one function (`recordSkillRun`), so tests and app cannot diverge. Screens are thin. Ear items and exercises are generated `Song`s run by the existing `Practice` and `PlayAlong` engines.

**Tech Stack:** Existing (Vite 8, TypeScript 7, Vitest 5, Playwright, Web Audio, Canvas). No new npm dependency.

**Spec:** [docs/plans/2026-12-01-progression-design.md](2026-12-01-progression-design.md). Research: [docs/research/2026-12-01-progression-research.md](../research/2026-12-01-progression-research.md). Directive: [.claude/rules/closed-loop.md](../../.claude/rules/closed-loop.md).

## Global Constraints

- Feature id `progression`, default on. Off: no welcome, no Path, Explorer or Ear entry, no stamp, no evidence written. `persona` is ignored and the app is today's app.
- `settings.persona: 'path' | 'explorer' | 'free'`, default `'free'`. Missing or invalid → `'free'`. No profiles.
- Mastery: ≥ 85 % hits over the last 20 occurrences, ≥ 8 occurrences, ≥ 2 distinct local dates. P1: 3★ at 100 % on 2 songs on 2 dates. Constants in `src/progress/config.ts`.
- Never shaming: `masteredAt`, credits and stamps are never cleared. No red. Every station opens. A station ahead shows "Ahead of your path — try it anyway".
- Song credit: a run at Medium or Hard with ≥ 2★, either mode, credits every node the song requires. Exercises count as songs.
- Rhythm evidence comes only from Play-along notes (`dtMs` non-null). Hit: graded and |dtMs| ≤ 120 (`DT_LIMIT` in `weakness.ts`).
- Evidence is written only when the instrument is soprano (instruments plan, if merged).
- Store changes are additive. An old `flute-hero.v1` blob loads unchanged. A malformed `progression` slice loads as defaults.
- PD tunes only with an opened source in `LIBRARY_SOURCES`. No copyrighted melody anywhere in the repo.
- All generated songs: MIDI 60–86, beats on the 1/12 lattice, `isValidSong` passes.
- English UI strings in `src/i18n/en.ts`. 360 px portrait. `en.ts` and `style.css` are shared, so UI tasks (6, 7, 8) run one at a time (project-ops).
- Every decision marked "my call, 2026-12-01, revisit" in the spec is recorded in `.claude/skills/design-decisions/SKILL.md` in Task 9.

## Review Focus

1. **One code path for evidence.** `playScreen` and `tests/helpers/playOffline.ts` both build stats with `statsOfRun` and record with `recordSkillRun`. For every node with a removal in the spec table, the clean render on 2 dates is mastered and the removal is not. Tasks 1–3.
2. **Stations match the research.** `stationOf` puts all 24 library songs at the research station. Every station holds ≥ 1 song or 2 exercises. Task 4.
3. **Placement places.** The beginner model lands at station 2 and the station-10 model at 11. The by-ear parent's 3 cards include N8 or N9, and R4 or E2. Task 7.
4. **Nothing locks, nothing drops.** Every station screen opens its songs. A worse later run never clears a mastery, credit or stamp. With `progression` off or persona `'free'`, the home screen equals today's list. Tasks 2, 8, 9.
5. **Old data and backfill.** A fixture store with Medium ≥ 2★ runs of the station 1–10 songs is stamped 1–10 on the first Path launch and nothing beyond. A blob without `progression` loads unchanged. Tasks 1 and 4.

---

### Task 1: Feature, persona, store slice and the shared run-stats builder

**Files:** Create `src/game/runStats.ts`, `src/progress/config.ts`, `tests/game/runStats.test.ts`, `tests/helpers/playOffline.ts`; Modify `src/features.ts` (+ test), `src/storage/store.ts` (+ test), `src/game/weakness.ts` (`NoteStat` fields), `src/ui/playScreen.ts` (call `statsOfRun`), `src/i18n/en.ts`.

**Interfaces:**
- `NoteStat` gains optional `firstTry?: boolean; squeak?: boolean; slur?: boolean`. `pickWeakness` ignores them.
- `statsOfRun(song: Song, judgements: GradedJudgement[], tones: (ToneSample | null)[], mode: Mode): NoteStat[]` — one entry per `song.notes[i]`, in order. `firstTry`: Practice `grade === 'perfect'`, Play-along a non-null grade other than `'close'`. Move the builder out of `playScreen.ts` if drills Task 6 left it inline.
- `playOffline(song, audio, sampleRate, mode: Mode, level: Level): { result: Result; stars: number; stats: NoteStat[] }` — `runOffline` → `trackOffline` → `Practice` or `PlayAlong` → `toneOf` → `statsOfRun`. Test helper only, no rule of its own.
- `Settings.persona`. Store slice `progression: { evidence: Record<SkillId, Ev>; credited: Partial<Record<SkillId, 'song' | 'backfill' | 'placement'>>; stamps: Record<number, string>; ignored: SkillId[]; welcomed: boolean; backfilled: boolean; placed: boolean }`, `Ev = { recent: string; n: number; days: string[]; masteredAt?: string }` (`recent` = last 20 as `'1'`/`'0'`, `days` = last 5 distinct ISO dates). Accessors: `getProgression()`, `updateProgression(fn)`.
- `FeatureId` gains `'progression'`, default on.

- [x] Step 1: failing tests: `statsOfRun` on a judged Practice and Play-along run gives `firstTry` per the rule and `squeak` from the tone; `playOffline` of a clean render gives every `firstTry` true and 3★; persona default and round-trip; invalid persona → `'free'`; malformed `progression` → defaults; a v1 blob without the slice loads unchanged; `isOn('progression')` default true.
- [x] Step 2: run — FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0.
- [x] Step 5: Commit `feat: progression feature, persona setting and shared run stats`.

### Task 2: Skill map, evidence and the per-node closed loop

**Files:** Create `src/progress/skills.ts`, `src/progress/evidence.ts`, `tests/progress/evidence.test.ts`, `tests/helpers/playerModel.ts`, `tests/loop/skills.loop.test.ts`; Modify `tests/helpers/virtualPlayer.ts` (`shiftMs`), `src/storage/store.ts`, `src/ui/playScreen.ts` (call `recordSkillRun` after `addRunStats`).

**Interfaces:**
- `type SkillId = 'N1' | … | 'E2'` (31 ids). `SKILLS: { id: SkillId; label: string; needs: SkillId[] }[]` from the spec's skill-node table.
- `type RunMeta = { mode: Mode; level: Level; tempo: number; stars: number; listened: boolean; ear?: boolean; date: string }`.
- `occurrences(song: Song, stats: NoteStat[], meta: RunMeta): { id: SkillId; hit: boolean }[]` — the spec's "Occurrence" column and hit rules. Uses note index, `startBeat` from the song, `timeSig`, `pickupBeats` and `keySig`. Skips rhythm nodes when `mode === 'practice'`. Returns `[]` when `stats.length !== song.notes.length`.
- `addOccurrences(ev: Ev | undefined, hits: boolean[], date: string): Ev`; `isMastered(ev): boolean`; `known(p, id): boolean`; `gaps(p): SkillId[]` (prerequisites known, not ignored, not known).
- Store `recordSkillRun(song, stats, meta)` — writes nothing when `progression` is off or the instrument is not soprano.
- Virtual player: `shiftMs?: Record<number, number>` moves single note onsets (rhythm removals, evened pairs, syncopation shifted to the beat).
- `playerModel.ts`: `type PlayerModel = { knows: SkillId[] }`; `renderAs(model, song, seed)` applies the spec's removal for every node the song requires that the model does not know.

- [x] Step 1: failing unit tests: each occurrence rule on a hand-built song; mastery thresholds (7 vs 8 occurrences, 1 vs 2 dates, 84 % vs 85 %); `masteredAt` stays after 20 misses (Review Focus 4); `gaps` respects `needs` and `ignored`.
- [x] Step 2: failing **closed-loop** test, one row per node with a removal (N1–N13, T1–T3, T5, R1–R7, M2, K1, P1): a song that gives ≥ 8 occurrences (library song or a generated one) is rendered clean, played through `playOffline` in Play-along Medium on 2 dates → mastered; rendered with the removal → not mastered. The test prints a gap table (node, clean hit %, removed hit %, expected) and records any node whose removal does not move the evidence. M1 is checked as an aggregate of a 3/4 song.
- [x] Step 3: run — FAIL. Step 4: implement. Step 5: `npm run gate` — exit 0, paste the gap table.
- [x] Step 6: Commit `feat: skill map and evidence with per-node closed loop`.

### Task 3: Slur detector and the Listen flag

**Files:** Create `src/audio/articulation.ts`, `tests/audio/articulation.test.ts`, `tests/loop/articulation.loop.test.ts`; Modify `src/audio/tracker.ts` (onset carries `slur`), `src/song/types.ts` and `src/song/validate.ts` (`Note.slur?: boolean`), `src/song/notation.ts` (a slur marker, chosen after reading the parser, documented in its header), `src/game/runStats.ts`, `src/ui/playModel.ts` (`listened`), `src/ui/playScreen.ts`, `tests/helpers/virtualPlayer.ts` (`tongueAll`, `slurAt`).

**Interfaces:**
- `articulationAt(frames: AnalysedFrame[], onsetIdx: number): 'tongued' | 'slurred'` — slurred when no level dip ≥ 6 dB in the 60 ms before the onset and the attack clarity (first 50 ms) is ≥ 0.70. Only pitch-change onsets are classified.
- Virtual player: `tongueAll?: boolean` renders a 25 ms −10 dB dip before every note, `slurAt?: number[]` drops the dip before those notes. Defaults keep today's WAVs unchanged.
- T4 occurrence: a note with `slur: true` in the score. Hit when the detected onset is slurred and first-try.
- `listened`: true after Listen is pressed on that song screen, reset when the screen closes. E2 occurrences come only from runs with `listened === false`.

- [x] Step 1: failing tests: **closed loop** — 3 library songs rendered `tongueAll` with `slurAt` on every second pitch change, run through `runOffline` and the tracker, give a confusion table (tongued/slurred × detected); assert ≥ 90 % on both diagonals and record the measured numbers in the test comment; T4 with and without slurs moves the evidence (mastered vs not); default render output is byte-identical to before (seeded); a run with `listened: true` adds no E2 occurrence, a run without it adds one per note; `parseMelody` reads the slur marker and `isValidSong` accepts `slur`.
- [x] Step 2: run — FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0, e2e count unchanged.
- [x] Step 5: Commit `feat: slur detector and listened flag`.

### Task 4: Stations, credit, backfill and skill exercises

**Files:** Create `src/progress/stations.ts`, `tests/progress/stations.test.ts`, `tests/fixtures/store-station10.json`; Modify `src/storage/store.ts`, `src/main.ts` (play route resolves `ex-` ids).

**Interfaces:**
- `STATIONS: { n: number; title: string; done: SkillId[]; intermission: Drill['kind'] | 'echo' }[]` from the spec's station table.
- `requires(song: Song): SkillId[]`; `stationOf(song): number` — the first station whose cumulative `done` set covers `requires(song)`.
- `stationExercises(n: number): Song[]` — 2 songs, ids `ex-<n>-1` and `ex-<n>-2`, from `makeDrill` over a deterministic 4-bar etude built from the station's notes and lengths. `exerciseById(id): Song | null`.
- `creditRun(p, song, meta): SkillId[]` — the song credit rule. `stationDone(p, n)`, `currentStation(p)` (first not done, 14 when all done), `newStamps(before, after): number[]`.
- `backfill(store): void` — once (`backfilled`): song credit for every song with a stored Medium or Hard run of ≥ 2★, then every stored `NoteStat` run replayed through `occurrences` (date = today).
- `reviewSong(n, isoDate): Song | null` — one song from stations < n, rotating by date.

- [x] Step 1: failing tests: `stationOf` for all 24 library songs equals the research table (Review Focus 2) — if the computed placement differs, fix the `done` mapping, never the expected table, and note the change in the spec; every station has ≥ 1 song or 2 exercises; exercises are 20–40 s, MIDI 60–86, on the lattice, `isValidSong`; **closed loop**: each exercise of stations 1 and 3 rendered and run through `playOffline` at Medium in Practice → 3★ and the station's nodes credited; `backfill` on `store-station10.json` stamps stations 1–10 and not 11 (Review Focus 5); running `backfill` twice changes nothing; a later 1★ run clears nothing.
- [x] Step 2: run — FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0.
- [x] Step 5: Commit `feat: path stations, credit, backfill and skill exercises`.

### Task 5: PD tunes for the empty stations

**Files:** Modify `src/library/songs.ts` (songs, `LIBRARY_SOURCES`, `station` comment per song), `tests/library/songs.test.ts`, `tests/progress/stations.test.ts`; Create `tests/loop/pathLibrary.loop.test.ts`.

**Interfaces:** `LIBRARY_SOURCES: Record<string, { url: string; edition: string; page: string; transcribed: string }>` — the goals plan's shape. Create it if goals is not merged, extend it if it is. Candidates (spec table): Hot Cross Buns, Au clair de la lune, Mary Had a Little Lamb, Ode to Joy phrase 1, Old MacDonald, Go Tell Aunt Rhody, Aura Lee, Vem kan segla förutan vind, Joy to the World, Amazing Grace, Greensleeves, When the Saints, Oh! Susanna, Swing Low.

- [x] Step 1: open a PD edition for each candidate on IMSLP, Mutopia or FolkWiki (check each FolkWiki transcription's own licence). Transcribe in written soprano pitch. A tune without an opened, readable source stays out and goes to the follow-up tracker with the reason.
- [x] Step 2: failing tests: every added song has a `LIBRARY_SOURCES` entry with an `https://` URL; all pass `isValidSong`; each sits at the station the spec names (`stationOf`); the station-placement table in `stations.test.ts` is extended, never edited; **closed loop**: each added song rendered and run offline → onsets 1:1 with its notes. Pin the e2e test song by id first if `make-wav.ts` still picks the shortest song.
- [x] Step 3: run — FAIL. Step 4: implement. Step 5: `npm run gate` — exit 0, paste the list of added and skipped tunes.
- [x] Step 6: Commit `feat: public-domain tunes for path stations 1, 2, 3, 11, 12, 13`.

### Task 6: Ear mode

**Files:** Create `src/progress/echo.ts`, `src/ui/earScreen.ts`, `tests/progress/echo.test.ts`, `tests/loop/echo.loop.test.ts`; Modify `src/ui/router.ts` (+ test), `src/main.ts`, `src/i18n/en.ts`, `src/ui/style.css`.

**Interfaces:**
- `ECHO_RUNGS`: 8 rungs (B A G step, low D leap, F♯, E5, dotted, 6/8, F and B♭, C♯), each `{ nodes: SkillId[]; make(seed: number): Song }` — 2 bars, ≤ 8 notes.
- `nextRung(rung: number, ok: boolean): number` — 1-up/1-down, clamped 0–7.
- Route `{ name: 'ear' }` for `#/ear`. The synth plays the item, then `Practice` judges it with lanes and staff hidden. 12 s per item. "Listen again" replays without a miss. A completed item records an E1 hit through `recordSkillRun` (`meta.ear = true`) plus its note occurrences. Test ids `ear-start`, `ear-again`, `ear-result`.

- [x] Step 1: failing tests: items are valid, deterministic per seed and use only their rung's notes; staircase sequence for a fixed ok/miss list; **closed loop**: each rung's item played back by the virtual player and fed to `Practice` completes with all notes first-try; with `wrongAt` on one note the item does not complete in 12 s → E1 miss; 10 clean items on 2 dates → E1 mastered.
- [x] Step 2: run — FAIL. Step 3: implement; gated by `isOn('progression')`. Step 4: `npm run gate` — exit 0. Step 5: screenshot `#/ear` at 360×740.
- [x] Step 6: Commit `feat: ear mode echo items`.

### Task 7: Explorer placement and challenge cards

**Files:** Create `src/progress/placement.ts`, `src/progress/cards.ts`, `src/ui/placementScreen.ts`, `src/ui/exploreScreen.ts`, `tests/progress/placement.test.ts`, `tests/progress/cards.test.ts`, `tests/loop/placement.loop.test.ts`; Modify `src/ui/router.ts` (+ test), `src/main.ts`, `src/i18n/en.ts`, `src/ui/style.css`.

**Interfaces:**
- `rangeOf(events: TrackEvent[], tones: ToneSample[]): { low: number; high: number } | null` — notes held ≥ 300 ms without a squeak.
- `heardNotes(song: Song): number[]` — pitches ≥ 3 times in a Record-pipeline result (`segment` + `quantize`).
- `type PlacementResult = { range; echo: { rung: number; ok: boolean }[]; heard: number[]; sight: { songId: string; hitRate: number; onTimeRate: number } | null }`.
- `sightSong(credited: SkillId[]): Song` — the highest-station library song whose note nodes are all credited.
- `place(r: PlacementResult): { credited: SkillId[]; station: number }` — the spec's 4 rules. Station = `stationOf(sight song)` + 1 if passed, else `stationOf(sight song)`.
- `pickCards(p, library: Song[]): Card[]`, `type Card = { node: SkillId; drill: Drill; song: Song | null }` — 3 gaps by prerequisite depth, then occurrence count. No gaps → one Ear card.
- Routes `#/placement` (4 steps, step counter, "Skip" on each) and `#/explore` (cards, "Not now" adds to `ignored`, Ear button). Test ids `place-step-<n>`, `card-<id>`, `card-ignore-<id>`.

- [x] Step 1: failing unit tests: `rangeOf` skips squeaky extremes; `place` rules on hand-built results; `pickCards` order, `ignored`, and the Ear card when no gaps.
- [x] Step 2: failing **closed-loop** test with 3 player models from `playerModel.ts`: beginner (N1 R1 T1), station-10 child (all `done` nodes of stations 1–10), by-ear parent (all note nodes except N8 and N9, R1–R3, M1, E1, not E2). For each model the virtual player renders all 4 steps: a chromatic sweep over its range, echo items on the staircase via `renderAs`, a known tune via `renderAs`, and the sight-read song via `renderAs`. Each goes through `runOffline` and the same functions the screen calls. Assert stations 2 and 11 (Review Focus 3) and the parent's cards. Print the placement table (model, credited, station, cards, expected) and the total scripted duration (≤ 200 s).
- [x] Step 3: run — FAIL. Step 4: implement; gated by `isOn('progression')`. Step 5: `npm run gate` — exit 0, paste the placement table.
- [x] Step 6: Commit `feat: explorer placement check and challenge cards`.

### Task 8: Welcome, home by persona, Path screens and stamps

**Files:** Create `src/ui/welcome.ts`, `src/ui/pathScreen.ts`, `src/ui/stationScreen.ts`; Modify `src/ui/songList.ts` (tabs), `src/ui/endScreen.ts` (stamp), `src/ui/settingsSheet.ts` (persona picker), `src/ui/router.ts` (+ test), `src/main.ts`, `src/i18n/en.ts`, `src/ui/style.css`.

**Interfaces:**
- `#/welcome` once when `progression` is on and `welcomed` is false: buttons `welcome-path`, `welcome-explorer`, `welcome-free`, `welcome-skip` (= free). Choosing Path runs `backfill` before the first render.
- Home: persona `'path'` → station list above a `tab-songs` tab, `'explorer'` → explore screen above the tab, `'free'` → today's list without tabs.
- `#/path`: rows `station-<n>` with `stamp-<n>`, `here` on the current station. `#/path/<n>`: songs (stars), the review song, exercises, the intermission, and the "Ahead of your path — try it anyway" line when `n > current`. Every song link opens.
- End screen: `stamp-new` with "Station N stamp" when `newStamps` is non-empty.
- Settings: `persona-path`, `persona-explorer`, `persona-free`.

- [x] Step 1: failing tests (router and pure view models): route parsing; station view model for current, done and ahead; the persona → home mapping; `progression` off → welcome and tabs absent.
- [x] Step 2: run — FAIL. Step 3: implement. Step 4: `npm run gate` — exit 0. Step 5: screenshots at 360×740: welcome, station list with stamps, station screen ahead, end screen with a stamp.
- [x] Step 6: Commit `feat: welcome, path screens and station stamps`.

### Task 9: e2e closed loop, docs and skills

**Files:** Create `e2e/progression.spec.ts`; Modify `e2e/make-wav.ts` (render `ex-1-1` and echo rung 0 seed 1 with the virtual player), `README.md`, `docs/ROADMAP.md`, `.claude/skills/design-decisions/SKILL.md`, `.claude/skills/recorder-audio/SKILL.md`. Create `.claude/skills/progression/SKILL.md`.

- [x] Step 1: e2e tests, each spec block with its own `launchOptions` WAV: (a) fresh store → welcome → "Follow the path" → station 1 is `here`; play `ex-1-1` at Medium in Practice with the fake mic → 3★, `stamp-new` says "Station 1", back on `#/path` station 2 is `here` and `stamp-1` is visible; (b) a song run after Listen stores `listened: true` in the run meta, a run without Listen stores `false` (read through `page.evaluate` on `localStorage`); (c) `#/ear` with the rung-0 WAV → `ear-result` shows a completed item; (d) `feature-progression` off → no welcome, no `tab-songs`, no `stamp-new` after a run, home equals today's list (Review Focus 4); (e) 360 px: welcome, path and explore screens do not scroll sideways.
- [x] Step 2: `npm run gate` — exit 0, paste the e2e count. Stub check: make `isMastered` return false and `creditRun` return `[]`, confirm (a) fails, restore from a copy (`cp x x.bak`).
- [x] Step 3: docs: README (Path, Explorer, Ear mode, persona, the switch); ROADMAP; new skill `progression` (the mastery rule, the station mapping and every deviation from the research table, the measured gap tables from Tasks 2, 3 and 7, the player-model technique, the tunes skipped for lack of a source); design-decisions: every "my call, 2026-12-01, revisit" row from the spec; recorder-audio: the articulation detector and its measured confusion table. Run `python3 scripts/check_context_budget.py` — exit 0.
- [x] Step 4: Commit `test: progression e2e; docs and skills`.
- [x] Step 5: MANUAL (kids and parent): first Path launch on each child's phone — the stamps match the stations they play; the parent runs the placement check — the 3 cards name real gaps; one Ear item by each player. Record the results in the follow-up tracker.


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

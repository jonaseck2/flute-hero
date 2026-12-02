# Easy version, second attempt — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** On Easy, songs with flair lose only their ornaments and stay recognisable: every library song's Easy version
passes a recognisability gate, and a "Name that tune" page collects the family's answers that set the gate.

**Scope:** in: the recognisability metric, the ornament fold rule with the gate, un-parking `easyVersion`, the
name-that-tune page and its report script, docs. Out: learning from a corpus (approach B), changes to Medium/Hard.

**Verification:** `npm run gate` exits 0 (typecheck, unit, build, e2e) and `python3 scripts/check_context_budget.py`
prints OK. The closed-loop test `tests/loop/easyVersion.loop.test.ts` prints the per-song table and asserts every song
with an Easy version is identified, keeps its skeleton, scores ≥ `EASY_MIN_SELF` and gets 3 stars in Play along through
the virtual player. Prerequisites: none (no network, no device).

**Failure modes / RCA:** the first rule (2026-12-01, `src/game/easyVersion.ts`) chose notes by length and beat
position only. The short note of a dotted figure, or a leap inside a flourish, carried the tune, so British Grenadiers
became unrecognisable (parent, on the phone). Measured: its self-score fell below 0.6. The fix chooses by melodic
role and gates every song on the measured score.

**Tech Stack:** TypeScript, Vitest, Playwright, Vite multi-page.

**Spec:** [2026-12-02-easy-version-2-design.md](2026-12-02-easy-version-2-design.md)

## Global Constraints

- Gate start value `EASY_MIN_SELF = 0.68` (school British Grenadiers against the fife version).
- `FOLD_BELOW_S = 0.25`; at most 1 in 3 notes of a bar fold; never two equal pitches side by side after a fold.
- Leap = 3 semitones or more. Step = 1 or 2 semitones.
- Feature id `easyVersion`, default on, not parked. Medium and Hard keep every note.
- English UI, never shaming. Pages outside the app are not precached (`build/swPlugin.ts` SKIP).
- e2e specs import `test` from `./base`.

## Review Focus

1. A song whose every reduction fails the gate: Easy must equal the full song at Easy tempo, no chip.
2. Pickup bars and 6/8: structural main beats and phrase ends land on the right notes.
3. A run that starts on a main beat: the main-beat note is kept, only the rest of the run folds.
4. The user's own songs (imported, scanned) go through the same gate against the library plus themselves.
5. Name-that-tune distractors never include the right song twice or a second song with the same tune (the two
   British Grenadiers).

---

### Task 1: Recognisability metric

**Files:**
- Modify: `src/match/matcher.ts` (export `matchScore(query: Note[], song: Song): number`, the unthresholded
  normalised score; `matchSong` uses it)
- Create: `src/game/recognise.ts`
- Test: `tests/game/recognise.test.ts`, `tests/match/matcher.test.ts`

**Interfaces:**
- Produces: `EASY_MIN_SELF = 0.68`; `structuralNotes(song: Song, tempo: number): Set<number>` (indexes, rules from the
  spec's "structural" list); `recognisability(easy: Song, original: Song, library: Song[], tempo: number):
  { self: number; identified: boolean; skeleton: boolean; pass: boolean }`. `identified` searches `library` plus
  `original` when it is not in the library.

- [x] Write tests: `matchScore` equals `matchSong`'s score when above 0.6 and returns values below 0.6; `structuralNotes`
  marks main beats, phrase first/last, song first/last, contour extremes (≥ 3 semitones one side), leap targets, long
  notes, using small hand-written songs; `recognisability` of a song against itself is `{self: 1, identified, skeleton,
  pass}`; the school British Grenadiers against the fife version gives `self` within 0.005 of 0.68.
- [x] Run, see red. Implement. Run, see green. `npx tsc --noEmit` clean.
- [x] Commit.

### Task 2: Ornament fold rule with the gate, un-parked

**Files:**
- Modify: `src/game/easyVersion.ts`, `src/features.ts` (drop `parked`, default true), `src/i18n/en.ts` (chip text,
  feature help), `tests/features.test.ts`
- Test: `tests/game/easyVersion.test.ts`, `tests/loop/easyVersion.loop.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `easyVersion(song, tempo, library = LIBRARY, opts?: { heavy?: boolean }): { song: Song; folded: number;
  self: number }`. `heavy` doubles the limits (2 in 3 per bar, 0.4 s) for the name-that-tune page only. When the
  result fails `recognisability`, it returns the song unchanged with `folded: 0` (heavy is never gated).
- Chip: `easyVersionInfo(n) = 'Easy version: ${n} quick ornament notes are left out.'`

- [x] Rewrite unit tests for the spec's figures: a neighbour note folds, a passing note folds, a step run of 3 folds
  into the note before it, a short leap target stays, a short contour extreme stays, a phrase's last note stays; keep
  the existing equal-pitch, 1-in-3 and main-beat tests; a song whose reduction fails the gate comes back unchanged.
- [x] Loop test: for every library song print `id, folded, self, identified`; assert each song with `folded > 0`
  passes the gate and keeps its skeleton; assert British Grenadiers (fife) folds more than 0 notes and passes; keep the
  existing 3-star Play along and Practice checks on the British Grenadiers Easy version.
- [x] Red, implement, green. Full `npx vitest run` and `npx tsc --noEmit`.
- [x] Commit.

### Task 3: Name that tune page and report

**Files:**
- Create: `name-that-tune.html`, `src/nameThatTune/page.ts`, `src/nameThatTune/quiz.ts`, `scripts/tune-report.ts`
- Modify: `vite.config.ts` (input), `build/swPlugin.ts` (SKIP), `package.json` (`"tune:report": "tsx scripts/tune-report.ts"`)
- Test: `tests/nameThatTune/quiz.test.ts`, `tests/nameThatTune/report.test.ts`, `e2e/name-that-tune.spec.ts`

**Interfaces:**
- `makeQuiz(library: Song[], seed: number, n = 12): QuizItem[]` with `QuizItem = { songId: string; version:
  'original' | 'easy' | 'heavy'; self: number; choices: string[] }` — only songs where Easy folds something; 4
  choices, unique, never both British Grenadiers; versions spread evenly.
- `report(results: Answer[]): { version: string; asked: number; correct: number }[]` plus the lowest `self` named
  correctly by most listeners. JSON per answer: `{ songId, version, self, answer, correct, listener }`.
- Page: listener name field, Play button (app synth, first 8 bars), 4 choice buttons + "I don't know", progress
  "3 of 12", end table, Download JSON. Uses the app's existing synth (the Listen path).

- [x] Unit tests for `makeQuiz` (seeded, unique choices, distractor rule, version spread) and `report`.
- [x] e2e: open the page, answer 12 items, the table shows 12 rows, the download is valid JSON with 12 answers; the
  built `sw.js` does not list `name-that-tune.html`.
- [x] Red, implement, green. Commit.

### Task 4: Docs, skill, tracker

- [x] README: Easy version paragraph and the name-that-tune page. `design-decisions` SKILL.md: replace the PARKED and
  first-rule paragraphs with the ornament rule, the gate, the measured table, approach B as a rejected-for-now option
  with its reason. `docs/runbooks/name-that-tune.md` (handoff-style): who, how long (5 min each), steps, how to send
  the JSON.
- [x] Commit. Close-out with gate evidence; tracker row 48 Done, new row for the name-that-tune run.

## Close-out evidence (2026-12-02)

`E2E_PORT=4178 npm run gate` on feat/easy-v2: exit 0. Vitest `Test Files 114 passed | 2 skipped (116)`,
`Tests 1610 passed | 5 skipped (1615)`. Playwright `84 passed (3.2m)`. Budget `OK: 5729 <= 6000`.

Per-song table (tests/loop/easyVersion.loop.test.ts): british-grenadiers 18/158 folded, self 0.691; york-fusiliers
32/252, 0.686; the-general-toast 16/152, 0.719; var-tupp-ar-dod 6/64, 0.754; road-to-boston 10/120, 0.780;
la-marseillaise 3/105, 0.929; evighetspolskan 2/120, 0.959; kling-klang 1/82, 0.970; the other 29 songs unchanged.
Parked rule for comparison: british-grenadiers 38 folded, self below 0.6.

Open human check: the family's Name that tune run (docs/runbooks/name-that-tune.md, tracker).

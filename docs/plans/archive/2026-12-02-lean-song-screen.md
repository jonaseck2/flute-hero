# Lean song screen and song list — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** On a phone the song screen opens with the lanes and Start visible without scrolling, rare controls sit in
one options sheet, the recorder is an app setting only, and the song list shows one row per song.

**Scope:** in: song screen layout, options sheet, recorder chip, song list rows, e2e updates. Out: the game screen
during a run, visual restyle, new features.

**Verification:** `npm run gate` exits 0 and `python3 scripts/check_context_budget.py` prints OK. New e2e
`e2e/lean-layout.spec.ts` at viewport 390 × 844: on a song screen the `start` button and the lanes' bottom edge are
inside the viewport with `scrollY = 0`; the list shows at least 6 song rows in the first viewport; at 360 px neither
screen scrolls sideways. Prerequisites: none.

**Tech Stack:** TypeScript DOM (`el` helper in `src/ui/dom.ts`), CSS in `src/ui/style.css`, Playwright.

**Spec:** [2026-12-02-lean-song-screen-design.md](2026-12-02-lean-song-screen-design.md)

## Global Constraints

- Every existing testid keeps working; moved controls keep theirs. New testids: `song-options` (⋯ button),
  `song-options-sheet`, `options-close`, `recorder-chip`.
- e2e specs import `test` from `./base`; a spec that clicks a moved control calls `openSongOptions(page)` from `./base`.
- A feature that is off has no row in the sheet. 360 px: no horizontal scroll.
- `src/ui/playScreen.ts`, `src/ui/songList.ts`, `src/i18n/en.ts`, `src/ui/style.css` are edited by both tasks: run
  them one at a time.

## Review Focus

1. Changing the recorder in Settings while a song screen is open: the screen shows the new recorder on return.
2. Drill and loop screens (no players, no harmony): the sheet shows only what applies, or the ⋯ is absent.
3. Take turns / Team / Duet chosen in the sheet: the visible mode row hides as it does today, and Start runs that mode.
4. The sheet open during a run: ⋯ is disabled while a run is active.
5. A long song title on 360 px: the ⋯ stays on screen.

---

### Task 1: Song screen with the options sheet

**Files:** Modify `src/ui/playScreen.ts`, `src/ui/style.css`, `src/i18n/en.ts`, `e2e/base.ts`, the e2e specs that
click moved controls (concert, transpose, goals, follow, harmony, together, drums, goal-ladder, instrument specs).
Create `src/ui/optionsSheet.ts`, `e2e/lean-layout.spec.ts` (song-screen half).

**Interfaces:** `optionsSheet(title: string, rows: (HTMLElement | false | null | undefined)[]): { node: HTMLElement;
open(): void; close(): void }` — a bottom sheet with a close button (`options-close`), Escape closes it.
`openSongOptions(page: Page): Promise<void>` in `e2e/base.ts` clicks `song-options` and waits for the sheet.

- [x] e2e first: `lean-layout.spec.ts` song-screen checks (Start and lanes in the first viewport at 390 × 844, no
  sideways scroll at 360 px). Run it, see red on today's layout.
- [x] Remove the per-song recorder buttons (`song-instrument-*`); add `recorder-chip` beside the title when the
  recorder is not soprano. Update the instrument e2e specs to set the recorder in Settings.
- [x] Build the sheet; move players, second part, tempo, key, follow, march click, concert link, goal chart, tips into
  it, and add Phrase by phrase and Share rows (moved from the list). Keep level + mode + Listen + Start visible.
- [x] Update e2e specs to call `openSongOptions`. `npx tsc --noEmit`, `npx vitest run`, build, run the touched specs.
- [x] Commit.

### Task 2: Song list rows and top bar

**Files:** Modify `src/ui/songList.ts`, `src/ui/style.css`, `e2e/lean-layout.spec.ts` (list half), e2e specs that use
`share-*` or `phrases-*` on the list.

- [x] e2e first: at 390 × 844 at least 6 song rows are visible; no `phrases-*` in the list; each row's `share-*`
  button sits on the same line as the goal star, directly left of it; top bar buttons on one row at 390 px. See red.
- [x] One row per song; the share icon stays in the row, inline directly left of the goal star (parent, 2026-12-02);
  the phrases link leaves the row (it is in the sheet); one-line top bar.
- [x] Parent, 2026-12-02: Tuner and "Mic check" move to the Settings sheet as two link rows (testids `tuner-link`
  and `mic-test-link`, same targets as today); the list footer and the top-bar Tuner button go. Quick drill becomes
  the first row of the song list, shaped like a song row (title "Quick drill", subtitle the drill's target, e.g. the
  weak note or song, testid `quick-drill` kept), not a top-bar button.
- [x] Update specs; tsc, vitest, build, touched specs. Commit.

### Task 3: Docs and close-out

- [x] README screenshots/text for the song screen; `design-decisions` SKILL.md entry (sheet rule: frequent controls
  visible, rare in the sheet; recorder is app-wide). Full gate. Close-out.

## Close-out evidence (2026-12-02)

`E2E_PORT=4177 npm run gate` on feat/lean-ui: exit 0. Vitest `Test Files 114 passed | 2 skipped (116)`,
`Tests 1610 passed | 5 skipped (1615)`. Playwright `94 passed (3.2m)`.

`e2e/lean-layout.spec.ts`: at 390 x 844 Start and the lanes are on screen without scrolling; 9 song rows in the first
viewport; at 360 px the three stars' right edges agree within 1 px (failed at 240-314 px on the earlier CSS); share icon
top right of the song screen, left of the options button.

Parent's additions during the build: Tuner and Mic check into Settings; Quick drill as a dynamic song row; share icon
moved from the list to the song screen's top bar; settings wheel right of the title, actions (Create, Scan, Record)
left; three outline stars right-aligned; meta text on the note bars' baseline; rounded, detailed fingering chart.
Open human check: Quick drill row look on a phone with run stats (tracker).

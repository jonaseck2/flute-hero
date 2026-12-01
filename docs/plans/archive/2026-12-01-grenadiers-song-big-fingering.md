# The British Grenadiers (song) and a large fingering chart

**Goal.** Two changes the parent asked for on 2026-12-01:

1. The kids' version of The British Grenadiers is in the song library. It is the simple song tune in G, the one on their school sheet. The existing fife version stays beside it.
2. During a run, the fingering for the next note shows as a large, dimmed recorder on the right side of the note lanes. It covers the full height above the hit line, so a child can read it at a glance while playing.

**Scope.**
- In: one new library song with a `LIBRARY_SOURCES` entry. The fife version's title gets " (fife)" appended. The big fingering replaces the 72 px legend beside "Next", and the same rules decide when it shows: always on Easy, for 3 s after a long press on "Next" on other levels. Both changes sit behind existing feature toggles (`legend`) or need none (a library song).
- Out: un-parking Easy version (roadmap, Later). The other instruments' charts are unchanged in content, only drawn larger. No new setting for opacity or side.

**Verification.**
- `npm run gate` (typecheck, 1160+ unit tests, build, e2e at 4 workers) is green. CI runs the same command plus `python3 scripts/check_context_budget.py`.
- Task 1: `tests/loop/library.loop.test.ts` plays every library song through the virtual player and the real `RunToneLog`. It must show `british-grenadiers-song` at 3 stars, with the console line printing its note count. A new unit test checks that bars 1–8 of the new song match the 8 bars read from the kids' sheet (pickup D4 | G D G A | B2 A B C | D G B A G F# | G. …).
- Task 2: the new e2e `e2e/big-fingering.spec.ts` (Easy, Practice, fake mic) asserts that during the run `[data-testid="fingering"]`:
  - sits inside `.stage`;
  - has a box height ≥ 60 % of the stage height;
  - has its right edge within 16 px of the stage's right edge;
  - has computed opacity ≤ 0.35;
  - leaves the page without sideways scroll at 360 px;
  - is absent on Hard without a long press, and with the `legend` feature off.
  The existing `levels.spec.ts` legend tests keep passing.
- Red check: each new test fails with the change stubbed out (copy-restore, never `git checkout`).

## Rulings

- **Ruling:** the big chart replaces the small one. **Why:** two charts of the same note compete for the eye. **Cost if wrong:** one line brings the small one back.
- **Ruling:** opacity 0.28, drawn above the lane canvas with `pointer-events: none`. **Why:** the canvas paints an opaque background, so a chart behind it would not show, and notes must stay readable through it. **Cost if wrong:** a CSS value.
- **Ruling:** source of the song version is Chappell, *Popular Music of the Olden Time* (1859), p. 152 ("as played by the band of the Grenadier Guards"), in G, cut time, read as 4/4, melody = the top note of each chord. **Why:** a public-domain print in the same key as the kids' sheet. The kids' sheet is used only to resolve a smudged note, never as the source. **Cost if wrong:** a wrong note, caught by the bar 1–8 test or by the kids.

## Tasks

### Task 1: The British Grenadiers (song)

- [x] Read Chappell p. 152 bar by bar at high zoom. The scan is https://www.traditionalmusic.co.uk/popular-music-olden-times-1/popular-music-of-olden-times1%20-%200252-1.png. Count each note against the staff lines. Do not estimate from a slope. Write A (8 bars, with pickup) and B ("But of all the world's brave heroes … British Grenadier", repeated as the chorus) as melody strings.
- [x] Add `british-grenadiers-song` to `src/library/songs.ts`: title "The British Grenadiers (song)", 4/4, keySig 1, bpm 100, pickup 1, `tags: ['march']`, and a `LIBRARY_SOURCES` entry (URL, edition, page 152, transcribed date, note on the chorus repeat). Rename the fife title to "The British Grenadiers (fife)" and keep its id.
- [x] Unit test: bars 1–8 equal the kids'-sheet reading (Verification). Station: `stationOf` places it and `tests/progress/stations.test.ts` lists it under NEWER.
- [x] `design-decisions` skill: the kids' reference version is the song in G. The Easy-version parking was judged on the fife version.

### Task 2: Large dimmed fingering chart

- [x] `src/ui/playScreen.ts`: `showLegend` appends the chart to `.stage` (not `nextPair`), class `legend big`. Its height is `view.hitY` and its width is height / 3 (the SVG viewBox is 40×120). Re-size on the stage ResizeObserver. The note name keeps its text beside "Next".
- [x] `src/ui/style.css`: `.legend.big { position: absolute; top: 0; right: 4px; opacity: .28; pointer-events: none; }`. The SVG fills the box.
- [x] `e2e/big-fingering.spec.ts` as in Verification. Red-check it.
- [x] `recorder-audio` or `design-decisions` skill: one line on where the chart is and why it is dimmed.

## Human checks

- Kids: on a phone, the big chart is readable mid-run and does not hide the notes in the rightmost lane.
- Kids: The British Grenadiers (song) sounds like their sheet.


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

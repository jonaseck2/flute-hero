# Lean song screen and song list — design

Parent, 2026-12-02, with phone screenshots: "The gui is a bit crowded and I need to scroll down to see the notes.
Learn it phrase by phrase listed under every song is a bit much. Flute should be a single app setting, not a song
one. Can we brainstorm a new leaner gui, more space for notes and game, less crowded with buttons." Parent chose the
layout below ("Go with the layout").

## Intent

On a phone the song screen opens with the lanes visible and the Start button in reach, without scrolling. The song
list shows more songs per screen. Nothing is removed: rare controls move one tap away.

- **Goal:** on a 390 × 844 CSS px phone viewport the lanes' hit line and Start are on screen at load, no scroll.
- **Goal:** one row per song in the list.
- **Non-goal:** new features, new visual style, changes to the game screen during a run.
- **Anti-goal:** a control that a kid uses every session hidden behind a sheet. Level, mode, Listen and Start stay
  on the screen.

Evidence for what is frequent: the kids' first session (tracker row 60) used Practice, Play along, levels and Listen.
Nothing in the app counts control use, so the split below rests on that session and on what each control does.

## Song screen

```
┌───────────────────────────┐
│ ‹  300-årig koral     ⋯   │   ⋯ opens the options sheet
│ [Easy|Med|Hard] [Prac|Along]
│ Listen            [Start] │
│      lanes + staff        │
│      (rest of height)     │
└───────────────────────────┘
```

- Top bar: back, title (the easy-version and transposed chips stay beside the title as small chips), ⋯ button
  (`testid: song-options`).
- One compact row: level segmented control and mode segmented control (Practice / Play along), small size.
- One row: Listen (ghost) and Start (primary).
- Mode info line, best score and the goal chart move into the sheet or go: the best score shows as the chip under the
  title, the goal chart moves to the sheet.
- **Options sheet** (a bottom sheet, the same component style as the settings sheet): Players (Solo / Take turns /
  Team / Duet), Second part, tempo, key, Follow me, March click, Phrase by phrase, Concert, Share, goal chart,
  the tips that were in More.
- **Recorder** leaves the song screen. Settings → Recorder sets it for the whole app (that row exists already).
  When the recorder is not soprano, a small chip beside the title says so ("Alto").

## Song list

- One row per song: title, metre and note count on one small line, difficulty bars, stars, goal star.
- "Learn it phrase by phrase" leaves the row; it is in the song's options sheet. The share icon stays in the row,
  inline directly left of the goal star, not on a line below (parent, 2026-12-02). Share is also in the sheet.
- Top bar: title, then one row of buttons: Settings (icon), New song, Scan, Record. Small buttons on one line,
  wrapping only below 360 px.
- Parent, 2026-12-02: "Tuner and mic check at the bottom could fit settings. Quick drill should look more like a very
  simple dynamic song option and fit more in the song list." Tuner and Mic check are link rows in the Settings
  sheet. Quick drill is the first row of the list, in the song-row shape: a song generated for today, its subtitle the drill's target, its content changing as the weak spots change.

## Constraints

- Every existing testid keeps working. A control that moves into the sheet keeps its testid. e2e specs that click a
  moved control open the sheet first through one helper in `e2e/base.ts` (`openSongOptions(page)`).
- Feature toggles keep their meaning: a feature that is off has no row in the sheet.
- 360 px wide: no horizontal scroll (existing progression e2e checks this; add the song screen).
- English UI.

## Approaches

| approach | trade-off |
|---|---|
| **Options sheet behind ⋯ (chosen by the parent)** | One tap for rare controls, nothing removed, testids kept |
| Collapse the setup after the first run | Saves space only after a run; first view still scrolls |
| Drop rare features | Least UI, but loses features the parent asked for |

## Left to the builder

- Sheet open/close animation, exact chip sizes.
- Whether the sheet closes after a choice (it should for Concert and Phrase by phrase, which navigate away).

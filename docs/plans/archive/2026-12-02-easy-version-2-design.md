# Easy version, second attempt — design

Parent's request, 2026-12-02: "skipping notes is not skipping flare. The song needs to be recognizable. Can we get
some data to learn how to simplify a song, how do we measure recognizability?" Parent's mandate: plan it and build it.

## Intent

On Easy, a song with much flair (The British Grenadiers fife version, the marches) becomes playable for an 11- and a
13-year-old, and still sounds like the same song. The first rule (2026-12-01) folded notes by length alone. On the
parent's phone the folded British Grenadiers was unrecognisable. It is parked (`parked: true` in `src/features.ts`).

- **Goal:** remove ornaments (flourishes), never melody notes. A listener names the tune from the Easy version.
- **Goal:** a number for recognisability that the build checks for every library song, and human data that sets
  its threshold.
- **Non-goal:** new arrangements, changed pitches, changed rhythm of the kept notes beyond absorbing a folded note.
- **Anti-goal:** an Easy version that scores well on the metric but that the kids do not recognise. The human test
  exists to catch that.

## Measurements behind this design (2026-12-02, parked rule at Easy tempo 0.7)

`matchSong` self-score = the folded song as the query against its original alone (normalised Smith-Waterman over
intervals plus a rhythm bonus, `src/match/matcher.ts`, threshold 0.6). Grid = share of eighth-note grid points where
the original and the folded song sound the same pitch.

| song | folded | grid | self-score |
|---|---|---|---|
| british-grenadiers (fife) | 38 of 158 | 0.94 | below 0.6 |
| york-fusiliers | 38 of 252 | 0.98 | 0.62 |
| var-tupp-ar-dod | 20 of 64 | 0.92 | 0.65 |
| la-marseillaise | 15 of 105 | 0.95 | 0.70 |
| the-general-toast | 16 of 152 | 1.00 | 0.72 |
| road-to-boston | 10 of 120 | 1.00 | 0.78 |
| kling-klang | 3 of 82 | 1.00 | 0.91 |
| evighetspolskan | 4 of 120 | 0.99 | 0.94 |

- The self-score agrees with the parent's ear on the one labelled song: British Grenadiers fails it.
- The grid measure does not separate it (0.94 against 0.92 for another song), so it is not used as the gate.
- A human simplification exists in the library: `british-grenadiers-song` (school version, Chappell 1859) is the same
  tune as the fife version without the flourishes. As a query against the fife version it scores **0.68**. That is
  one positive label: a simplification people recognise scores at least 0.68.

## Recognisability metric

`recognisability(easy, original, library)`:

1. **Self-score:** `matchSong(easy.notes, [original])` score, unthresholded (the matcher gets a function that
   returns the raw score).
2. **Identified:** over the whole library, the best match is the original.
3. **Skeleton kept:** every structural note (below) of the original is still in the Easy version at the same beat
   and pitch. A rule that breaks this is a bug, not a lower score.

Gate for a song to get an Easy version: identified, skeleton kept, self-score ≥ `EASY_MIN_SELF`. The start value is
0.68 (the school British Grenadiers). If a song's best reduction is under the gate, the song has no Easy version:
the chip does not show, and Easy is the full song at the slower tempo, as today.

## Human data: "Name that tune"

A page `name-that-tune.html` (like `poly-test.html`: a separate page, not in the app's menus, not precached).

- It plays a short excerpt (first 8 bars) of a song in one of three versions: original, the new Easy version, or a
  heavier reduction (the rule with its limits doubled), in random order, with the app's own synth.
- The listener picks the title from 4 choices (the right one plus 3 other library songs) or "I don't know".
- After 12 items, the page shows a result table and a Download JSON button: song, version, self-score, answer,
  correct.
- `npm run tune:report -- <folder of JSON files>` prints, per version, the share named correctly and the
  self-score at which recognition drops. That sets `EASY_MIN_SELF`.

Why this design: it measures exactly the anti-goal (a kid who does not recognise the tune), it needs no recorder,
and it takes about 5 minutes per person. The heavier version gives points below the gate, so the threshold is
bracketed from both sides.

## Approaches

| approach | what | trade-off |
|---|---|---|
| **A. Ornament rule + metric gate + name-that-tune (chosen)** | Fold only notes that music theory calls ornamental, check every song with the metric, calibrate with the family | Small, testable, explainable. The threshold rests on few listeners until more data arrives |
| B. Learn the reduction from a corpus | Train on annotated reductions (for example the GTTM database, the Meertens Tune Collections) | More general, but licences are research-only or unknown, and the training data is classical or Dutch folk, not marches. Kept as a later option |
| C. No folding | Easy = slower only, as today | Zero risk. British Grenadiers stays out of reach, which is the reason for the request |

## The ornament rule

A note is **structural** (never folds) when any of these is true:

- It is on a main beat (the pulses of `mainBeats`, as today).
- It is the first or last note of a phrase (`splitPhrases` in `src/game/phrases.ts`), or the first or last note of the song.
- It is a contour extreme: higher than both neighbours or lower than both, by 3 semitones or more on at least one side.
- It is reached by a leap (3 semitones or more from the note before) or leaves by a leap to a structural note.
- It lasts at least `FOLD_BELOW_S` (0.25 s) at Easy tempo.

A short non-structural note is **ornamental**, and may fold, only when it is one of these figures:

- **Neighbour note:** a step (1–2 semitones) away from the note before, and the note after has the same pitch as
  the note before.
- **Passing note:** a step from the note before and a step to the note after, in the same direction.
- **Run note:** inside a run of 3 or more short notes moving by step in one direction between two structural
  notes. The run folds into the note before it, keeping the run's first note when it is on a half-beat.

A folded note's length goes to the kept note before it, as today. Two equal pitches never become neighbours, and at
most 1 in 3 notes of a bar fold (both kept from the first rule).

The parked rule's failure (a dotted figure's short note carries the tune) is answered twice: a short note that is a
leap or a contour extreme is structural, and the metric gate catches whatever the rule still gets wrong.

## Constraints

- Closed loop (`.claude/rules/closed-loop.md`): a test renders the Easy version with the virtual player, runs it
  through the app's detector, and checks the run scores like the symbolic song (no note lost to detection).
- Feature id `easyVersion` stays the switch. It is un-parked: default on, settings row back.
- Medium and Hard keep every note.
- English UI. Never shaming: the chip says what happened ("Easy version: 12 quick ornament notes are left out").

## Left to the builder

- Data structure for the report script's input; the exact excerpt length if 8 bars is too long for a song.
- How "heavier reduction" doubles the limits (1 in 3 → 2 in 3, and 0.25 s → 0.4 s is the start).

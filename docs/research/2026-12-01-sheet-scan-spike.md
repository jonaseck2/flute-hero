# Sheet scan spike: phone photo to Song, in the browser (2026-12-01)

Question: can Flute Hero turn a phone photo of a school recorder sheet into a `Song` (notes, rhythm,
title) on the device, with no upload, so that a child's copyrighted homework song stays private?
Time box: about 3 hours. Branch `spike/sheet-scan`, not merged.

## Recommendation

**Do not build it now.** On 19 real photos the measured pipeline reads 63.4% of pitches and 53.2% of
note lengths correctly. On the 14 clear photos a child would have to fix about 27 of 42 notes per page
(12.6 pitches and 14.1 lengths). Entering the song in the existing editor takes less effort than that.

The "tap a suggestion" correction does not rescue it at this accuracy. The pipeline flags 9.2 notes
per page. When the child taps the top suggestion on every flagged note, pitch accuracy goes from 63.4%
to 63.1% and length accuracy goes from 53.2% to 47.5%. Most errors are missed notes, extra notes,
beam counts and key signatures. A per-note alternative of one staff step or one neighbour length does
not cover them. 90% of flagged notes are wrong, and 64% of unflagged notes are also wrong.

**Revisit as build-with-limits** when a second spike reaches 90% pitch accuracy on clear single-staff
photos. The limits are: one voice, treble clef, a printed sheet photographed flat, and a crop the child
drags. The levers are listed under "What a second spike would try".

## What was measured

### Set-up

- Photos: 32 phone photos of the children's sheets (3000×4000 JPEG). 17 of them show the first 19
  library songs in `src/library/songs.ts`. These songs were transcribed by hand from the same photos and
  are the ground truth. The photos were read in place and never entered the repository. The mapping from
  photo to song is kept in the session scratchpad.
- Ground truth in printed form: the library plays repeats out (A A B B, first and second endings). The
  harness folds them back to what is printed: one copy of each repeated body, plus both endings, with a
  D.C. tail dropped. This rule is mechanical and approximate.
- Simulated user input per photo: a crop rectangle around the song, and the number of staves per
  system for the three multi-voice scores (the child taps their own voice).
- Pitch accuracy: Levenshtein alignment of detected MIDI pitches against the printed ground truth.
  The score is exact matches divided by ground-truth notes. Missed and extra notes both cost.
- Length accuracy: among the aligned notes with the correct pitch, the share with the correct number
  of beats.
- Harness: `npx tsx scripts/sheet-scan-eval.ts <dir of decoded photos>`. The pipeline is
  `src/scan/omr.ts`, a single file of about 600 lines with no dependencies.
- Hardware: an Apple Silicon Mac with Node 22. Phone timing was not measured.

### Results per song

"Hard" marks a photo that was judged hard by eye before scoring: blurred, faint, or a multi-voice score.

| song id | notes (gt/det) | pitch | length | flagged | pitch after top tap | length after top tap | bars (gt/det) | key right | ms |
|---|---|---|---|---|---|---|---|---|---|
| jingle-bells | 30/50 | 97% | 86% | 2 | 97% | 86% | 10/11 | yes | 381 |
| nu-tandas-tusen-juleljus | 28/30 | 71% | 95% | 1 | 71% | 95% | 9/5 | yes | 236 |
| var-tupp-ar-dod | 64/79 | 38% | 8% | 30 | 38% | 8% | 6/0 | yes | 301 |
| uti-grona-lunden (hard) | 26/39 | 46% | 83% | 16 | 50% | 69% | 10/0 | no | 449 |
| ulv-rav-och-hare | 42/69 | 88% | 70% | 26 | 88% | 70% | 10/0 | no | 310 |
| vinden-gar-i-traden | 53/55 | 64% | 44% | 15 | 64% | 44% | 10/1 | yes | 289 |
| nu-gronskar-det | 46/42 | 46% | 62% | 5 | 46% | 62% | 14/5 | no | 353 |
| skye-boat-song (hard) | 29/23 | 52% | 60% | 2 | 52% | 60% | 15/7 | no | 313 |
| french-branle | 25/33 | 88% | 73% | 6 | 88% | 64% | 6/1 | no | 193 |
| 300-arig-koral (hard) | 28/17 | 43% | 100% | 16 | 39% | 9% | 8/0 | no | 316 |
| farandole | 51/51 | 76% | 33% | 7 | 76% | 31% | 12/2 | yes | 184 |
| tra-pa-nalen | 28/28 | 64% | 44% | 0 | 64% | 44% | 8/3 | no | 183 |
| det-stod-en-jungfru | 44/40 | 77% | 79% | 1 | 75% | 79% | 19/4 | yes | 464 |
| den-blomstertid-nu-kommer | 39/64 | 95% | 100% | 7 | 95% | 100% | 13/12 | yes | 380 |
| evighetspolskan | 49/68 | 92% | 20% | 16 | 92% | 16% | 10/0 | yes | 332 |
| kling-klang (hard) | 54/27 | 15% | 0% | 5 | 15% | 13% | 8/0 | no | 179 |
| fairy-dance | 52/42 | 52% | 4% | 6 | 48% | 4% | 8/1 | yes | 225 |
| langdans-fran-skane (hard) | 61/22 | 31% | 26% | 1 | 31% | 26% | 14/0 | no | 499 |
| vysjnij-volotjok | 40/50 | 70% | 21% | 12 | 70% | 21% | 12/2 | yes | 214 |

### Summary

| metric | all 19 | clear 14 |
|---|---|---|
| pitch accuracy (mean) | 63.4% | 72.7% |
| length accuracy (mean) | 53.2% | 52.9% |
| flagged notes per page | 9.2 | — |
| pitch / length after tapping the top suggestion | 63.1% / 47.5% | — |
| pitch / length if the child picks the right one of 3 shown | 63.4% / 53.2% | — |
| key signature right | 11/19 | — |
| mean absolute bar-count error | 7.9 bars | — |
| fixes per page (pitch + length) | — | 12.6 + 14.1 of 42 notes |
| pipeline time per page (desktop, Node) | 305 ms | — |
| title CER, largest OCR line | 50.4% | — |
| title CER, best of the OCR lines offered as choices | 20.7% (8/19 exact) | — |
| title OCR time (desktop) | 240 ms | — |

Calibration: 174 flagged notes are 90% wrong in pitch or length. 655 unflagged notes are 64% wrong.
The confidence values separate the two groups only weakly.

## Options surveyed

| option | licence | download | fit |
|---|---|---|---|
| (a) Classical pipeline in TypeScript (this spike) | own code, MIT | about 20 KB | Runs in 0.2–0.5 s per page on a desktop. Accuracy is above. |
| (b) oemer (BreezeWhite/oemer) | MIT | 236 MB of ONNX checkpoints (`unet_big` 161 MB, `seg_net` 75 MB) | Run locally in Python on 5 photos: 137–167 s wall time and 700–815 s of CPU time per page, with an 8.8 GB memory peak. It produced no MusicXML on any of the 5. Staff extraction or dewarping raised an error each time. Not feasible on a mid-range Android. |
| (b) homr (liebharc/homr) | AGPL-3.0 | segnet 25–67 MB plus a transformer of 22–119 MB | The licence rules it out for an MIT repo. |
| (b) Polyphonic-TrOMR | Apache-2.0 | research checkpoints | Expects clean single-staff crops. No ONNX export or photo pipeline is published. |
| (b) Sheet Music Transformer (SMT) | MIT | research checkpoints | Trained on scans. A browser port is a project of its own. |
| (c) tesseract.js 7.0.0 | Apache-2.0 | core WASM 2.7–3.3 MB, `swe.traineddata` 4.0 MB | Measured above. Fetch the Swedish data on first use and cache it offline in the PWA. |

## The classical pipeline (what exists on the branch)

1. Crop to the rectangle the child drags. Compute an integral image for local-mean thresholding.
2. Staff detection in 60 px strips. For each strip, shear by −0.24…+0.24, take a top-hat darkness
   profile, find five evenly spaced peaks (one missing peak allowed), and link strips into tracks. This
   handles rotation and page curl. The binary image alone lost faint staff lines, so the profile works
   on grey levels.
3. Rectify each staff to a fixed line spacing of 20 px. Remove the staff lines by run length.
4. Noteheads: fill small enclosed holes (hollow heads), then morphological opening with a 0.3-spacing
   radius. Stems, beams, text and lines disappear, and the heads remain.
5. Stems from the binary image plus a vertical-ridge map. Blurred stems drop out of the binary image.
   Beam and flag count at the stem end, then dots, bar lines, the clef, and the key signature (read from
   staves without a time signature).
6. Pitch = rounded staff position plus the key signature. Confidence = distance from the half-space
   lattice. Alternatives = one step up and one step down, and the neighbouring lengths.

Failure modes seen in the overlays:

- Thin stems and beams vanish on blurred or low-resolution photos. Eighth notes then read as
  quarter notes. This is the main cause of length errors (fairy-dance 4%, evighetspolskan 20%).
- Blur fills hollow heads, so half notes read as quarter notes.
- Bar lines are detected rarely (7.9 bars of error). Without bars there is no bar-sum check on the
  rhythm.
- Notes before the first stem the detector finds are dropped as header material.
- Accidentals inside a bar, rests, ties, repeat signs and endings are not read.
- Chord symbols, lyrics and pencil marks are mostly removed by the opening. The children's pencilled
  note names cause some extra notes (ulv-rav-och-hare reads 69 notes against 42).

## Correction UX (if built later)

Photo → detected noteheads drawn on the photo, low-confidence notes outlined → tap a note to get 2–3
suggestions (pitch one step up or down, the neighbouring lengths) → existing editor → Listen → save
as a private song with `origin: 'scan'`.

The measurement above shows that this flow only pays off when the scanner itself is right on about
9 of 10 notes. At 63% the suggestions do not contain the right answer for most errors.

A later option: the child plays the scanned tune, and the existing pitch detector aligns the played
notes to the scanned ones, so that mismatches become suggested fixes.

## What a second spike would try

- Rhythm from a bar-sum constraint: a reliable bar-line detector, then choose the lengths in each bar
  that sum to the time signature. This turns length errors into ranked suggestions that the constraint
  checks.
- Stems and beams detected on grey-level ridges at native resolution, before rectification.
- Guided capture: a live camera frame that waits until five staff lines are sharp and level.
- A small notehead/rest classifier (a CNN under 1 MB, ONNX) on the rectified staff strips in place of
  the morphological rules.

## Privacy and licences

- The photos were read from outside the repository and were never copied into it. Derived images
  (greyscale copies, overlays, title crops) were kept in the session scratchpad only. This document
  holds song ids and numbers only, no melody content.
- An in-app version would run on the canvas pixels of the photo. Nothing would be uploaded.
  tesseract.js needs its language data once from a CDN or from the app's own static files. That
  download carries no user data.

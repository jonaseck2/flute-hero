# Sheet Scan Second Spike (Detector Pipeline) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Measure whether a trained detector pipeline reads the family's 19 sheet photos well enough (90% pitch on the clear ones) to justify building the in-app scanner, and record the number either way.

**Scope:** In: training data tools, two YOLOX detectors, a note-type classifier, a TypeScript scanner that runs the ONNX models, the CPMS and family-photo evaluations, a browser timing run, the spike report. Out: camera screen, correction editor, feature flag, merging scanner code to `main` (the code stays on branch `spike/sheet-scan-2`; only the report and decision merge).

**Verification** (run on the GPU machine, in the worktree):

```bash
npx vitest run tests/scan2                                            # all pass (vite.config includes tests/** only)
npx tsx scripts/cpms-eval.ts ~/flute-hero-private/cpms/test           # prints pitch/type/note %, flat + curved
npx tsx scripts/sheet-scan-eval.ts ~/flute-hero-private/sheet-photos --engine detector   # prints the spike-1 table
npx playwright test e2e/scan-timing.spec.ts                           # prints ms per model in onnxruntime-web
npm run gate                                                          # still green
```

The spike is done when all five ran and the numbers are in the report. Passing the 90% bar is the
decision, not the completion criterion.

**Prerequisites (GPU machine):**
- NVIDIA RTX 4070, driver with CUDA 12, `nvidia-smi` works. If the machine runs Windows, work inside
  WSL2 Ubuntu (YOLOX training is Linux-first).
- Python 3.11, `uv`, Node 22, git access to this repo, Claude Code.
- `~/flute-hero-private/sheet-photos.tgz` copied from the Mac (177 MB, owner copies it by hand, see
  Task 0) and extracted to `~/flute-hero-private/sheet-photos/` (32 `.gray` + `.dim` pairs and
  `mapping.txt`). These are copyrighted private photos: never inside the repo, never uploaded.
- Disk: about 40 GB free for DeepScoresV2, CPMS, renders and checkpoints, all under
  `~/flute-hero-private/`.

**Failure modes / RCA (spike 1, `docs/research/2026-12-01-sheet-scan-spike.md`):** root cause was
hand-tuned morphology for symbol recognition. Thin stems and beams vanished on blurred photos (eighths
read as quarters), blur filled hollow heads (halves read as quarters), and bar lines were rarely found, so
no bar-sum check was possible. This plan replaces the morphology with trained detectors and a trained
note-type classifier, and adds bar-sum repair. The survey (`docs/research/2026-12-01-sheet-scan-survey.md`)
supplies the method: Liu et al. 2023.

**Architecture:** Stage 1, a YOLOX staff detector on the whole photo finds staff boxes. Per box, the
spike-1 column profile finds the five line positions. Stage 2, a YOLOX symbol detector runs on each staff
strip normalised to a fixed line spacing. Pitch comes from notehead y against the local lines plus key
signature and accidentals. A small CNN classifies each head's note type from a crop around it. Bar-sum
repair against the time signature fixes lengths.

**Tech Stack:** Python 3.11, PyTorch (CUDA), YOLOX (Apache-2.0), Verovio Python (data generation only),
OpenCV, pytest. TypeScript, onnxruntime-node (harness), onnxruntime-web (timing), vitest, Playwright.

**Spec:** `docs/plans/2026-12-01-sheet-scan-detector-design.md`

## Global Constraints

- No AGPL or non-commercial component in anything the app would ship: no Ultralytics, homr, Zeus weights.
- Photos, CPMS and DeepScoresV2 data, renders and weights live under `~/flute-hero-private/`, never in git.
  Weights are recorded in the report by sha256 and size.
- CPMS is cited as https://github.com/itec-hust/CPMS with the statement "no licence file; used by the
  owner's decision".
- Soprano recorder written range for generated melodies: C4 (MIDI 60) to D6 (MIDI 86).
- Output type is spike 1's `ScanNote` / `ScanResult` (`src/scan/omr.ts` on `spike/sheet-scan`), so the
  existing harness scores it.
- Prose in the report follows the repo's handoff-style skill.

## Review Focus

1. A photo taken at an angle (5–10° rotation, mild perspective) must give the same pitches as a flat one. Test in Task 6.
2. Lyrics, chord symbols and the children's pencilled note names near the staff must not become notes. Test in Task 2 (renders carry them) and Task 6.
3. Ledger-line notes (C4 below, A5 and above) must get the right pitch. Test in Task 6.
4. A blurred half note must not read as a quarter. Task 4 reports the per-class confusion matrix.
5. A multi-voice score with `voicesPerSystem: 3` must read only the top staff of each system. Test in Task 6.

---

### Task 0: Machine and worktree

**Files:** none in the repo.

- [x] **Step 1:** Owner copies `~/flute-hero-private/sheet-photos.tgz` from the Mac to the GPU machine
  (scp or USB) and extracts it to `~/flute-hero-private/sheet-photos/`. Check: `ls ~/flute-hero-private/sheet-photos | wc -l` prints `65`.
- [x] **Step 2:** Run `nvidia-smi` and `python3 -c "import torch;print(torch.cuda.is_available())"` after
  installing torch in a `uv` venv. Expected: the 4070 is listed, and `True`.
- [x] **Step 3:** Clone the repo, create worktree `../flute-hero-scan2` on new branch `spike/sheet-scan-2`
  from `main`, then `git checkout spike/sheet-scan -- src/scan/omr.ts scripts/sheet-scan-eval.ts` inside it.
  `npm ci`. Check: `npx tsx scripts/sheet-scan-eval.ts ~/flute-hero-private/sheet-photos` reproduces the
  spike-1 summary (63.4% pitch, 53.2% length). This proves the photos and harness arrived intact.
- [x] **Step 4:** Commit `chore: bring spike-1 scanner and harness onto spike/sheet-scan-2`.

### Task 1: Datasets in, converted to one box format

**Files:**
- Create: `scan-train/pyproject.toml`, `scan-train/classes.py`, `scan-train/convert_deepscores.py`, `scan-train/convert_cpms.py`
- Test: `scan-train/tests/test_convert.py`

**Interfaces:**
- Produces: COCO JSON per split under `~/flute-hero-private/data/<source>/{train,val}.json`, two tasks:
  `staff` (one class `staff`) and `symbol` (classes below). CPMS also produces
  `~/flute-hero-private/data/cpms/notes-<split>.json`: per staff-line image, a list of
  `{x, y, midi, type}` with `type` in `whole|half|quarter|eighth|sixteenth` and `dotted: bool`.
- `classes.py` exports `SYMBOL_CLASSES` in this order (the ONNX output index depends on it):
  `noteheadBlack, noteheadHalf, noteheadWhole, restWhole, restHalf, restQuarter, rest8th, rest16th,
  accidentalSharp, accidentalFlat, accidentalNatural, augmentationDot, barline, clefG,
  timeSig2, timeSig3, timeSig4, timeSig6, timeSig8`.

- [x] **Step 1:** Download DeepScoresV2 (dense version, Zenodo record 4012193) and CPMS (git clone) to
  `~/flute-hero-private/raw/`. Read each licence and write it into the report draft
  (`docs/research/2026-12-0X-sheet-scan-spike-2.md`). If DeepScoresV2 forbids this use, stop and tell the owner.
- [x] **Step 2: Write failing tests** `test_deepscores_maps_classes` (a hand-made 2-annotation sample maps
  `noteheadBlackOnLine` and `noteheadBlackInSpace` both to `noteheadBlack`, drops `stem`),
  `test_deepscores_staff_boxes` (5 `staff` line annotations become one `staff` box spanning them),
  `test_cpms_parses_note` (one fixture line yields `{midi, type, dotted}` equal to the label).
- [x] **Step 3:** Run `uv run pytest scan-train/tests/test_convert.py`. Expected: FAIL (modules missing).
- [x] **Step 4:** Implement both converters. CPMS has point labels only, so it feeds the note-type
  classifier (Task 4) and the evaluation (Task 7), not the symbol detector.
- [x] **Step 5:** Run the tests. Expected: PASS. Run both converters on the full data and print image
  and box counts per class into the report draft.
- [x] **Step 6:** Commit `scan-train: dataset converters` (code only, no data).

### Task 2: Synthetic recorder sheets with camera augmentation

**Files:**
- Create: `scan-train/melody.py`, `scan-train/render.py`, `scan-train/augment.py`
- Test: `scan-train/tests/test_synth.py`

**Interfaces:**
- `random_melody(seed: int) -> Melody` with fields `key_fifths` (−2..2), `time_sig` (one of 2/4, 3/4, 4/4,
  6/8), `notes: list[(midi | None, quarter_len, dotted)]`, 8–16 bars, all midi in 60..86, each bar summing
  to the time signature.
- `render_page(m: Melody, seed: int) -> (np.ndarray, staff_boxes, symbol_boxes, note_labels)`: Verovio
  with `svgBoundingBoxes`, 1–4 systems, random lyrics under 50% of staves and chord symbols above 30%,
  random pencil-like handwritten letters near 20% of notes. Labels use `SYMBOL_CLASSES`.
- `camera(img, boxes, seed) -> (img, boxes)`: perspective up to 8% corner shift, rotation ±10°, cylindrical
  curl, shadow gradient, Gaussian or motion blur, JPEG quality 30–90, paper texture noise. Boxes are
  transformed with the same warp.

- [x] **Step 1: Write failing tests** `test_melody_range_and_bars` (1,000 seeds: midi in 60..86, every
  bar sums right), `test_render_heads_match_notes` (heads in `symbol_boxes` equal pitched notes),
  `test_camera_keeps_boxes_on_heads` (after warp, the mean pixel inside each notehead box is darker than
  the page mean).
- [x] **Step 2:** Run. Expected: FAIL.
- [x] **Step 3:** Implement the three modules.
- [x] **Step 4:** Run. Expected: PASS.
- [x] **Step 5:** Generate 5,000 pages to `~/flute-hero-private/data/synth/`, written as the same COCO
  format as Task 1, plus `notes-train.json` in the CPMS note format. Save 20 overlay PNGs (boxes drawn) to
  `~/flute-hero-private/overlays/synth/` and inspect them.
- [x] **Step 6:** Commit `scan-train: synthetic recorder sheets with camera augmentation`.

### Task 3: Train and export the two YOLOX detectors

**Files:**
- Create: `scan-train/yolox_exps/staff.py`, `scan-train/yolox_exps/symbol.py`, `scan-train/strips.py`, `scan-train/export.sh`
- Test: `scan-train/tests/test_strips.py`

**Interfaces:**
- `staff_strip(img, staff_box, spacing) -> (np.ndarray, transform)`: crop the staff box with 4 line spacings
  of margin above and below, rescale so the line spacing is 12 px. The symbol detector trains and runs on
  these strips. The TypeScript twin in Task 5 must produce identical pixels.
- Outputs: `~/flute-hero-private/models/staff.onnx` (input 1×3×640×640) and `symbol.onnx` (input
  1×3×128×1024), opset 17, with sha256 printed.

- [x] **Step 1: Write failing test** `test_strip_spacing` (a synthetic staff with spacing 30 px becomes a
  strip where the measured line spacing is 12 ± 0.5 px).
- [x] **Step 2:** Run, see FAIL, implement `strips.py`, run, see PASS.
- [x] **Step 3:** Train the staff detector (YOLOX-S, DeepScoresV2 + synth pages). Starting point: 50 epochs.
  Report val mAP@0.5.
- [x] **Step 4:** Train the symbol detector (YOLOX-S, strips from DeepScoresV2 + synth). Starting point: 100
  epochs. Report val AP per class. If AP for `noteheadBlack` is below 0.95, raise synth share or epochs and
  record the change.
- [x] **Step 5:** `export.sh` writes both ONNX files and checks each with `onnxruntime` in Python on one
  val image (same boxes as PyTorch within 1 px).
- [x] **Step 6:** Commit `scan-train: YOLOX staff and symbol detectors, ONNX export` (configs and scripts only).

### Task 4: Note-type classifier

**Files:**
- Create: `scan-train/notetype.py`
- Test: `scan-train/tests/test_notetype.py`

**Interfaces:**
- Input: grey crop centred on the notehead, 4 line spacings left and right, 5 above and below, from the
  12-px-spacing strip, resized to 1×64×48. Output: 5 logits in order
  `whole, half, quarter, eighth, sixteenth`. Dots come from the detector's `augmentationDot`.
- Export: `~/flute-hero-private/models/notetype.onnx`.

- [x] **Step 1: Write failing test** `test_crop_is_centred` (crop of a known head has its darkest blob at
  the centre ± 2 px).
- [x] **Step 2:** Run, FAIL, implement, PASS.
- [x] **Step 3:** Train on synth `notes-train.json` + CPMS train split. Hold out CPMS test entirely. Report
  accuracy and the 5×5 confusion matrix on CPMS test crops (Review Focus 4).
- [x] **Step 4:** Export ONNX, verify the same argmax as PyTorch on 100 crops.
- [x] **Step 5:** Commit `scan-train: note-type classifier`.

### Task 5: TypeScript scanner on the ONNX models

**Files:**
- Create: `src/scan2/detect.ts`, `src/scan2/strip.ts`, `src/scan2/pitch.ts`, `src/scan2/rhythm.ts`, `src/scan2/scan.ts`
- Modify: `package.json` (devDependencies `onnxruntime-node`, `onnxruntime-web`)
- Test: `src/scan2/*.test.ts`

**Interfaces:**
- Consumes from spike 1 (`src/scan/omr.ts`): `Gray`, `Crop`, `ScanOptions`, `ScanNote`, `ScanResult`,
  `posToMidi`, `stripCandidates`, `cropGray`.
- `type Models = { staff: Session; symbol: Session; notetype: Session }` where `Session` wraps
  either onnxruntime package behind `run(name: string, input: Float32Array, dims: number[]): Promise<Float32Array>`.
- `scanSheetDetector(img: Gray, models: Models, opts?: ScanOptions): Promise<ScanResult>`.
- `staffLines(img: Gray, box: Box): LineModel` with `LineModel.bottomAt(x): number`, `LineModel.spacingAt(x): number`.
- `headToPos(y: number, x: number, lines: LineModel): number` returns half-spaces above the bottom line
  (ledger notes give values below 0 or above 8).
- `keySignature(symbols: Det[], lines: LineModel): number` (sharps positive, flats negative), from
  accidentals between the clef and the first note.
- `repairBars(notes: ScanNote[], barXs: number[], timeSig: [number, number], durProbs: number[][]): ScanNote[]`.

- [x] **Step 1: Write failing tests** with hand-made inputs (no models):
  `headToPos` gives −2 for a head one space below the bottom line (C4 in treble clef) and 10 for one
  space above the top line (Review Focus 3); `keySignature` gives 2 for two sharps on F5 and C5 lines;
  an in-bar sharp raises later notes on the same step until the bar line;
  `repairBars` on a 4/4 bar read as `quarter, quarter, quarter, half` with the half's second choice quarter
  returns the half changed to quarter, and leaves a bar that already sums alone, and leaves the first
  bar alone when it is shorter (pickup).
- [x] **Step 2:** Run `npx vitest run src/scan2`. Expected: FAIL.
- [x] **Step 3:** Implement. Letterbox and normalisation must match `strips.py` and the YOLOX exp files.
  Apply NMS in TypeScript. With `voicesPerSystem: n`, group staves by vertical order into systems of n and
  keep the first of each (Review Focus 5).
- [x] **Step 4:** Run. Expected: PASS.
- [x] **Step 5:** Add `strip parity` test: for 3 synth pages exported with their Python strips as `.npy`
  fixtures in `~/flute-hero-private/fixtures/`, the TypeScript strip differs by at most 2 grey levels mean.
  It skips with a message when the folder is absent (CI has no private data).
- [x] **Step 6:** Commit `scan2: detector-based scanner in TypeScript`.

### Task 6: Robustness checks on synthetic pages

**Files:**
- Create: `src/scan2/robust.test.ts`, `scan-train/make_fixtures.py`

- [x] **Step 1:** `make_fixtures.py` renders 10 held-out synth melodies three ways each: flat, rotated 8°
  with perspective, and with lyrics plus pencil letters. Writes `.gray`/`.dim` + truth JSON to
  `~/flute-hero-private/fixtures/robust/`.
- [x] **Step 2: Write tests** (skip when the folder is absent): pitch accuracy on rotated ≥ flat − 3
  points (Review Focus 1); note count with lyrics and pencil equals truth count ± 1 per page (Review
  Focus 2); a 3-staff system page with `voicesPerSystem: 3` returns only top-staff notes (Review Focus 5).
- [x] **Step 3:** Run `npx vitest run src/scan2`. Record each number in the report. A failing threshold
  is a finding to report, not a reason to tune on the family photos.
- [x] **Step 4:** Commit `scan2: robustness checks on synthetic pages`.

### Task 7: Evaluations

**Files:**
- Create: `scripts/cpms-eval.ts`, `e2e/scan-timing.spec.ts`, `scan-timing.html`
- Modify: `scripts/sheet-scan-eval.ts` (flag `--engine classic|detector`, default `classic`, awaits the async scanner)

- [x] **Step 1:** `cpms-eval.ts` runs the scanner on each CPMS test line image, matches predicted heads to
  labelled heads by x within 0.5 line spacing, and prints pitch, type and note accuracy (Liu et al.
  definitions) for flat (359), curved (241) and all (600). Liu's numbers for comparison: 99.23 / 96.87 / 96.29.
- [x] **Step 2:** Run the family-photo harness with `--engine detector` and both engines' tables into the
  report. Do not tune anything on these photos: they are the test set.
- [x] **Step 3:** `scan-timing.spec.ts` loads `scan-timing.html` in Chromium, runs all three models through
  onnxruntime-web (WASM backend, then WebGPU if available) on one 3000×4000 photo, and prints ms per stage
  and total, plus the three ONNX file sizes. Int8-quantise if total size exceeds 30 MB and report both.
- [x] **Step 4:** Run `npm run gate`. Expected: green. (Typecheck, unit tests and build green; game e2e specs fail on this machine on `main` too: report deviation 18.)
- [x] **Step 5:** Commit `scan2: CPMS eval, detector engine in the harness, browser timing`.

### Task 8: Report and decision

**Files:**
- Create: `docs/research/2026-12-0X-sheet-scan-spike-2.md`
- Modify: `.claude/skills/design-decisions/SKILL.md` (the sheet-scan entry)

- [x] **Step 1:** Write the report: recommendation first, then the CPMS table next to Liu et al., the
  family-photo table next to spike 1, robustness numbers, model sizes and sha256, desktop browser timing,
  licences, what was changed during training and its measured effect.
- [x] **Step 2:** Update the design-decisions entry: pass or fail against the 90% bar, with the numbers.
  If pass, name the follow-up plan (camera screen with level and sharpness guide, correction editor,
  `src/features.ts` flag, phone latency as a human check). If fail, name the measured failure.
- [x] **Step 3:** Commit the report and the skill change on the branch, cherry-pick both onto `main`
  and push. Scanner code stays on `spike/sheet-scan-2` (pushed).
- [x] **Step 4:** Human checks for the follow-up tracker: phone latency on the family's Android phone,
  scan of a new sheet the models have never seen.

# Sheet scan v2 models: facts (plan `docs/plans/2026-12-02-sheet-scan-v2-models.md`)

## Size

- **CRNN int8 is free.** Dynamic int8 (`quantize_dynamic`, QUInt8 weights) of `seq.onnx`: 17.55 → 4.44 MB. CPMS 600
  lines pitch/type/note 96.31/97.66/94.23 vs fp32 96.33/97.65/94.25; dev and robust identical. QInt8 is the same size
  and accuracy but runs 314 vs 187 ms per line in onnxruntime-node (fp32 127). fp16 (onnxconverter-common) does not run
  on the CPU execution provider.
- **The staff detector is the size problem** (YOLOX-S fp32 35.85 MB; dynamic int8 moves boxes, about −5 pitch points).
  v2 trains YOLOX-Nano (`yolox_exps/staff_nano.py`, depthwise, width 0.25; pretrained `yolox_nano.pth` from the YOLOX
  Apache-2.0 release) on the same data, and `staff_nano960.py` at 960 px on the dense data below.

## Whole photos (what the app reads) vs the dev harness

- The dev harness (`sheet-scan-eval.ts`) reads hand crops per song: there the detector finds exactly the expected
  staves on all 19 cases, and the 81 "extra notes" are mostly repeats the sheet prints twice while the truth lists
  them once (Jingle Bells: staff 3 repeats staff 1 note for note). Not a scanner bug.
- The app reads **uncropped** photos. `scripts/fullpage-staves.ts <photos> --truth <json> [--previews DIR]` runs the
  sequence arm on whole photos; `--truth ~/flute-hero-private/testset/fullpage-staves-truth.json` holds the music-staff
  count per photo (32 photos, 149 staves, counted by eye 2026-12-02). `STAFF_IN` env sets the detector input side.
- Baseline (YOLOX-S at 640): 135 of 149 found with notes, ≥ 16 missed, 2 extra. Misses: the top staff under a title
  (Kling Klang, Genom eld, Uti gröna lunden) and dense multi-voice pages (Blockflöjtsfest 12 staves → 6 boxes, some
  spanning two staves; Långdans and Nu grönskar: one box over a whole system). Cause: the synthetic training pages had
  one voice, ≤ 4 staves, no title. Same model exported at 960 / 1280: missed 12 / 32 (1280 shows staves at sizes it
  never trained on).
- Fix in training: `make_staff_pages.py` (1–3 voices per system, up to 12 staves, a DejaVu title + composer on 60 %),
  `build_staff_data.py PRIVATE 960` (staff-only set at any side; `build_yolo_data.py` stores 640 and also builds the
  symbol strips). Pipeline: `scan-train/v2_pipeline.sh` (resumable, markers in `logs/steps-v2/`).
- Fixed in code: one staff split **side by side** (gap 6 px, 103c32be) was read right half first. `mergeStaves` merges
  boxes sharing > 50 % of their height with a gap under one box height, and reads a row left to right.
- **Rejected: a five-line darkness check to drop non-staves.** Real photo staves score as low as 0.02 in the axis-aligned
  strip (a tilted staff crosses rows); the globe picture read as a staff scored 0.00. No threshold separates them. The
  app's per-line toggles handle the rare false staff (2 on 32 photos). Revisit only with a check that follows the staff.

## Squeezed pages

- `robust-eval.ts` now also squeezes the 10 flat fixtures to 0.55 and 0.75 of their width. Shipped CRNN: 64.4 % and
  99.4 % pitch. `seq_model.py train --scale-jitter --name seq2` resizes each training strip by 0.5–1.3 (guarded so CTC
  keeps ≥ 2·tokens + 1 steps; `tests/test_seq_jitter.py`). `--name` keeps the shipped `seq.pt`/`seq.onnx` untouched.

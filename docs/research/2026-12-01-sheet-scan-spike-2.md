# Sheet scan spike 2: detector pipeline (draft)

Status: in progress. Plan: `docs/plans/2026-12-01-sheet-scan-detector.md`. Branch: `spike/sheet-scan-2`.

## Recommendation

Not yet measured.

## Machine

- GPU: NVIDIA GeForce RTX 4070 Ti SUPER, 16 GB, driver 610.88.
- WSL2 Ubuntu. Python 3.11 venv with torch 2.6.0+cu124 (`torch.cuda.is_available()` is `True`). Node 22.

## Spike-1 baseline on this machine (Task 0)

The spike-1 harness on the 19 family photos gives 64.7% pitch and 52.7% length. The spike-1 report gives
63.4% and 53.2%. 18 of 19 pages agree exactly on every column. One page differs:

| song id | photo | spike-1 report pitch / length | this machine pitch / length |
|---|---|---|---|
| nu-tandas-tusen-juleljus | 81d8b106 | 71% / 95% | 96% / 85% |

Note counts (28/30), bars (9/5) and key agree for that page. Cause: the ground truth changed, not the
scanner. Commit `9d3572f` (2026-12-01 18:25, "melody from the 1899 first print") replaced the library melody
after spike 1 ran (`dedca28`, 08:34). The new transcription matches the photographed sheet better. All
comparisons in this report use the numbers from this machine (64.7% / 52.7%).

## Licences

| dataset | source | licence | use |
|---|---|---|---|
| DeepScoresV2 (dense, 0.74 GB) | Zenodo record 4012193 | CC BY 4.0 | training the staff and symbol detectors |
| CPMS | https://github.com/itec-hust/CPMS | no licence file; used by the owner's decision | note-type evaluation (test split held out) |

## Data (Task 1)

### DeepScoresV2

Val is every 10th train image by id. The deepscores set (slot 0 of `cat_id`) is used.

| task | split | images | boxes |
|---|---|---|---|
| staff | train | 1,225 | 13,111 |
| staff | val | 137 | 1,385 |
| staff | test | 352 | 3,864 |
| symbol | train | 1,225 | 330,238 |
| symbol | val | 137 | 33,571 |
| symbol | test | 352 | 100,864 |

Symbol boxes in train, per class: noteheadBlack 227,284; noteheadHalf 20,201; noteheadWhole 6,718;
restWhole 10,285; restHalf 2,235; restQuarter 6,810; rest8th 8,563; rest16th 1,892;
accidentalSharp 6,730; accidentalFlat 3,957; accidentalNatural 5,419; augmentationDot 17,263;
barline 0; clefG 7,652; timeSig2 241; timeSig3 790; timeSig4 3,296; timeSig6 214; timeSig8 688.

### CPMS

| split | line images | notes |
|---|---|---|
| train | 662 | 14,667 |
| test | 600 | 11,092 |

Note types in test: eighth 4,134 (+449 dotted); sixteenth 4,607 (+96 dotted); quarter 976 (+416 dotted);
half 254 (+54 dotted); whole 2; thirty-second 104.

## Evaluation sets and their limits

- **Dev set:** the 19 family photos spike 1 was built on (14 clear). Reused during development, so it is no
  longer clean. At 14 clear pages a mean has a wide interval: spike 1's 74.5% clear-page pitch is 63.8–84.2%
  (95%, page bootstrap).
- **Test set (frozen 2026-12-02, before any scanner output on it):** 5 photos never used in development,
  4 songs: Genom eld och vatten ×2, Svärdsdans, Premiärlåten (top of 2 staves, blurred), Ettan (top of 2,
  pencil marks). Excluded: one photo showing only part of Svärdsdans. ⚠️ Only Genom eld och vatten's
  transcription was checked by a person (by listening); the other three were read from the sheets by
  Claude. Cases and truth live in `~/flute-hero-private/testset/` (copyrighted, not in the repo).
- **CPMS:** one book of sight-singing exercises, dense in sixteenths, no lyrics, chords or pencil. A sanity
  check against Liu et al., not the decision. ⚠️ Leak: the staff-spacing method was chosen by checking
  per-page agreement on 20 of the 60 page photos that the CPMS test lines are cut from. Nothing was fitted
  to accuracy, but the CPMS numbers carry this caveat. CPMS ships 663 training items (one unlabelled);
  Liu et al. report 910 training lines; the difference is not explained by the repository.

## Independent review (2026-12-02, Fable)

Verdict: sound and defensible for the constraints, but the field has moved to per-staff image-to-sequence
models since about 2022. The survey's case against them rests on a CRNN trained on clean renders; with
real lines the same CRNN reached 95.1% pitch against the pipeline's 97.1% (Liu et al. 2023). Suggested a
parallel arm: a small sequence model on the same strips, scored on the same tables (owner agreed). Risks
it named: narrow synthetic data (one font, no ties/repeats/triplets), note types trained only on synthetic
crops, int8 hurting staff geometry, one global key and a 4/4 fallback for bar repair, CPMS unlike the family
sheets. Process: a frozen test set (done), insertions/deletions reported separately (done), intervals
(done), results per condition (lyrics, pencil, multi-voice).

## Models (so far)

| model | size fp32 | sha256 (fp32) | size int8 | quality |
|---|---|---|---|---|
| staff (YOLOX-S, 640×640) | 35.85 MB | `905f7d8ca066c78e8155d041a5addd92546fc410d4abf218b24252c7fde2e3d1` | 9.33 MB | val AP@0.5 0.980; ONNX = PyTorch boxes (0.000 px) |
| note type (CNN, 64×48) | 1.87 MB | `feb3e7e61bc547e137ca1df0096d4fcf7d61e7d2237d1b6bb780a005abc078ca` | 0.48 MB | synthetic val 99.53% (10,636 crops); half→quarter 1 of 812; ONNX argmax parity 100/100 |

Int8 (dynamic, weights only) on the staff detector, 60 val pages: same staff count everywhere, but the
vertical centre error grows from 0.4% of staff height (median; p95 2.0%) to 2.3% (p95 15.2%), and the
horizontal ends move by a median 28 px on 640 px pages. End-to-end effect: see the CPMS table.

## Deviations from the plan, with the reason

1. **DeepScoresV2 has a `staff` class** (one box per staff). The plan expected to build staff boxes from
   five staff-line annotations. The converter maps `staff` directly.
2. **DeepScoresV2 has no bar-line class** in either annotation set. The symbol detector learns `barline`
   from the synthetic renders (Task 2) only.
3. **CPMS line images have no note positions.** Each test item is a line image with a token sequence
   (`note-G4_half`, `barline`, ...). The page-level `label/*.json` files have positions, but only for the
   60 whole-page test photos, not the line crops. So:
   - CPMS cannot train the note-type classifier (Task 4). It trains on synthetic crops only. CPMS test
     stays held out for evaluation.
   - The CPMS evaluation (Task 7) scores the predicted note sequence against the label sequence (edit
     alignment, Liu et al. definitions), not by x position.
4. **CPMS has no flat / curved split in the data.** The test items end in `-1` (300) and `-2` (300). The
   plan's 359 flat / 241 curved split is not recorded in the dataset. The evaluation reports all 600.
6. **Stage 0 deskew added.** On synthetic pages rotated about 9°, an upright staff box covers half of the
   neighbouring staff. Straightening the photo first (projection profile, within 0.3° on test rotations)
   keeps staff boxes tight. Training pages pass through the same function.
7. **Strip height 160 px, not 128.** Four spacings of margin at 12 px spacing need 144 px; YOLOX needs a
   multiple of 32. Symbol detector input is 160×1024.
8. **DeepScoresV2 bar lines labelled by rule** (full-height dark column touching no annotated symbol),
   checked on overlays, so bar lines are not taught as background.
9. **Note-type confusion on real photos comes from the CPMS sequence evaluation**, not from crops. The
   page-level `label/*.json` coordinates are in an undocumented downscaled frame (fitted scale 2.2..2.4,
   varying by page), so they cannot place crops.
10. **Staff spacing by run length, not autocorrelation.** The first version failed on phone photos (3.0
   or negative spacings under dense beams; 39% of CPMS staves off their page median) and dropped 37% of
   synthetic training staves. Run-length mode: 0 of 194 off. Datasets rebuilt; note-type and symbol models
   retrained on the fuller data.
11. **Training speed:** YOLOX's SimOTA matching loops over every labelled box in Python; vectorised (same
   matching, tested) for the symbol detector: 0.43 → 0.285 s per batch.
12. **Staff boxes on phone photos are loose** (65..243 px tall for a ~23 px spacing) though confident
   (0.95–0.98). Spacing no longer depends on box height; strips centre on the box.
5. **CPMS label defects:** training item `91103007-9` has no label (skipped). One test label joins two
   notes without a space (`note-C#5_thirty_secondnote-B4_sixteenth`); the parser splits it. Four notes
   carry `_fermata`; they count as their base type. 104 thirty-second notes in test have no class in the
   five-type classifier; they count as type errors.

# Sheet Scan Spike 2, Sequence Arm (CRNN-CTC on staff strips) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Measure whether one small sequence model per staff strip reads the family photos as well as or better than the detector pipeline, mainly on note lengths, so the spike's decision compares both on the same tables.

**Scope:** In: token sequences for synthetic strips and CPMS training lines, a CRNN-CTC model trained on the GPU machine, ONNX export, `--engine seq` in the photo harness and in `cpms-eval.ts`, browser timing. Out: tap-to-fix positions (CTC gives rough x only), a transformer decoder, any app UI. Code stays on `spike/sheet-scan-2`.

**Verification** (GPU machine, in the worktree):

```bash
(cd scan-train && $V -m pytest -q)                                         # all pass, incl. token tests
npx tsx scripts/cpms-eval.ts --engine seq                                 # pitch / type / note on 600 CPMS lines
npx tsx scripts/sheet-scan-eval.ts ~/flute-hero-private/sheet-photos --engine seq --set dev
npx tsx scripts/sheet-scan-eval.ts ~/flute-hero-private/sheet-photos --engine seq --set test   # once, at the end
npx vitest run tests/scan2 && npm run typecheck
```

Done when all ran and the numbers sit next to the detector's in `docs/research/2026-12-01-sheet-scan-spike-2.md`.

**Prerequisites:** the spike-2 staff detector (`models/staff.onnx`), the synthetic pages (`data/synth`), CPMS
training lines (`raw/CPMS/semantic/training`), the GPU free (after the symbol detector finishes).

**Why (from the independent review, 2026-12-02):** the survey rejected sequence models on a CRNN trained on
clean renders (44% pitch on photos); with real lines the same CRNN reached 95.1% against the pipeline's 97.1%
(Liu et al. 2023). Rhythm is where the detector pipeline is weakest (spike 1: 53% length) and a sequence model
learns beams, flags, dots and bar context jointly.

## Global constraints

- Same strips as the detector (`strips.py` / `strip.ts`): one input path, so the arms differ only in the reader.
- Family photos are never used for training or tuning. The test set is run once, at the end, for both arms.
- Apache-2.0/MIT/BSD components only; model small enough for a phone (target < 15 MB fp32).

### Task 1: Token sequences

**Files:** Create `scan-train/seq_tokens.py`, `scan-train/build_seq_data.py`; Test `scan-train/tests/test_seq_tokens.py`

- Vocabulary: `n<midi>_<type>[.]` (midi 55..90, five types, dot), `r_<type>[.]`, `bar`. CPMS 32nds map to `sixteenth`
  (rare; counted as errors in the eval as before). Grace notes and ties are dropped.
- Synthetic strips: per staff, melody notes (render labels), rests and bar lines (symbol boxes) ordered by x.
- CPMS training lines: deskew → staff detector → strip, as at inference; tokens from the `.semantic` label.
- [ ] Tests: a rendered page's strip sequence equals the melody's notes and rests in order with one `bar` per
  bar; a CPMS label maps to the expected tokens; round trip tokens → (midi, beats) list.
- [ ] Build the dataset (strip PNGs + JSON lines) under `~/flute-hero-private/data/seq/`.

### Task 2: Model, training, export

**Files:** Create `scan-train/seq_model.py`

- CRNN: conv stack reducing height 160 → 1 and width by 4, BiLSTM 2×256, linear to vocabulary + blank; CTC loss.
- Train on synthetic strips + CPMS training lines (oversampled), validate on synthetic val + a CPMS train split.
- [ ] Export ONNX with dynamic width; check greedy decoding matches PyTorch on 50 strips.

### Task 3: Inference and evaluation

**Files:** Create `src/scan2/seq.ts`; Modify `scripts/sheet-scan-eval.ts`, `scripts/cpms-eval.ts`, `scripts/scan2-models.ts`, `e2e/scan-timing.spec.ts`

- [ ] `scanSheetSeq(img, models, opts)`: deskew → staff detector → strips → CRNN → greedy CTC → notes (midi, beats); same `ScanResult`.
- [ ] Run the verification commands; put both arms' numbers side by side in the report.

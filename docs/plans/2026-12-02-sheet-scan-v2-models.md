# Sheet Scan v2 Models Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The first scan on a phone downloads about a quarter of today's 54 MB, reads a squeezed page as well as a normal one, and stops reading lyric lines and titles as extra staves, with no loss of accuracy.

**Scope:** In: smaller models (int8 or fp16 CRNN; a smaller or properly quantised staff detector), scale augmentation and a CRNN retrain, the extra-staves fix in the shared staff step, release `sheet-scan-models-v2`, the app switched to it. Out: a new test set (needs new photos), tap-to-fix, the detector arm in the app, WebGPU.

**Verification:** Every number below is from the existing harnesses on the GPU machine, before and after, recorded in this plan and in `docs/research/2026-12-01-sheet-scan-spike-2.md`:

| check | command | today (fp32, release 2026-12-02) | bar for v2 |
|---|---|---|---|
| download | sizes of the two shipped files | 35.85 + 17.55 = 53.4 MB | ≤ 15 MB |
| CPMS 600 real lines | `npx tsx scripts/cpms-eval.ts --engine seq` | pitch 96.33, type 97.65 | pitch ≥ 95.8, type ≥ 97.1 |
| dev photos (19, reused) | `npx tsx scripts/sheet-scan-eval.ts --engine seq --set dev` | clear pitch 90.5 %, length 96.2 % | clear pitch ≥ 90.0 %, length ≥ 95.7 %; extra notes halved |
| robustness | `npx tsx scripts/robust-eval.ts --engine seq` | flat 100, rotated 90.2, text 10/10, multi 3/3 | none lower |
| squeeze 0.55 | the spike's squeeze fixture | 17/25 notes | ≥ 24/25 |
| app, closed loop | `npm run gate` with v2 in `public/models/` | SCAN-E2E 100 % / 100 % | 100 % / 100 %; CI gate green |

Prerequisites: `~/flute-hero-private` (data, dev photos, CPMS), the venv `~/scan-venv-root/.venv`, `gh` with write access (release). The test set is spent: never run `--set test`. The facts live in `.claude/skills/sheet-scan/SKILL.md`.

**Architecture:** Same pipeline: staff detector → strips → CRNN-CTC. Only the weights, the training data recipe and the staff-filtering code change. Every model change is a new file next to the old, so each step is measured against the same baseline.

**Tech Stack:** Existing: PyTorch 2.6, YOLOX, onnxruntime quantization, the TS harnesses.

**Spec:** this plan. Decision context: `design-decisions` (sheet scanning), the Fable review (risk: int8 hurts the staff geometry, try a smaller model).

## Global Constraints

- Family photos stay private; no new photos are needed. Never tune on the test set.
- Weights only in GitHub releases. The CPMS citation goes into the v2 release notes as in v1.
- One retrain of the CRNN at most per idea; each takes about 75 min (30 epochs × 151 s).
- Keep `onnxruntime-web/wasm` operators: no fp16-only kernels in the browser path; an fp16 file must still run in the e2e.

---

### Task 1: Quantise the CRNN (no training)

- [ ] `quantize.py MODELS seq` → `seq.int8.onnx` (dynamic, weights only); also an fp16-weights copy.
- [ ] Measure both against fp32 on CPMS, dev and robust. Keep the smallest within the bars.

### Task 2: Smaller staff detector

- [ ] Static int8 (QDQ, calibrated on 200 training pages) of today's YOLOX-S: measure. The dynamic int8 lost about 5 pitch points.
- [ ] Train YOLOX-Nano (0.9 M params) on the same staff data with the same settings; export; measure. Then YOLOX-Tiny if Nano misses the bars.
- [ ] Keep the smallest staff model within the bars.

### Task 3: Extra staves

- [ ] On dev: list each extra staff (box, score, size, what it covers) with `scripts/staff-debug.ts`-style output, no images kept.
- [ ] Fix in `findStaves` (shared by both arms) by rule from what the list shows (score floor, height vs median staff height, no notes read), with a unit test per rule, each seen red.
- [ ] Measure: extra notes on dev halved, no pitch or length loss; robust unchanged.

### Task 4: Scale augmentation and CRNN retrain

- [ ] Add horizontal scale jitter (0.5–1.3 of the strip width, same spacing) to the CRNN training data, with a test that the jitter keeps every token.
- [ ] Retrain (resumable, `train_seq_after.sh`), export, ONNX parity, then apply Task 1's quantisation.
- [ ] Measure: squeeze 0.55 ≥ 24/25, plus every bar in the table.

### Task 5: Release and switch the app

- [ ] Release `sheet-scan-models-v2` (staff + seq, SHA256SUMS, DeepScoresV2 and CPMS credits). `scripts/fetch-models.sh` points to it.
- [ ] `npm run gate` locally (scan specs) and in CI: SCAN-E2E 100 %. Deploy; check the live file sizes.
- [ ] Report, skills and tracker updated; close out.

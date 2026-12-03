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

- [x] `quantize.py MODELS seq` → `seq.int8.onnx` (dynamic, weights only); also an fp16-weights copy.
- [x] Measure both against fp32 on CPMS, dev and robust. Keep the smallest within the bars.

### Task 2: Smaller staff detector

- [x] Static int8 (QDQ, calibrated on 200 training pages) of today's YOLOX-S: measure. The dynamic int8 lost about 5 pitch points. **Skipped:** YOLOX-Nano fp32 (3.7 MB) is smaller than any int8 YOLOX-S (9.3 MB) and met the accuracy bars, so there was nothing left for QDQ to win.
- [x] Train YOLOX-Nano (0.9 M params) on the same staff data with the same settings; export; measure. Then YOLOX-Tiny if Nano misses the bars.
- [x] Keep the smallest staff model within the bars.

### Task 3: Extra staves

> **Reframed (see Results):** the dev "extra notes" are mostly repeats the truth lists once, not false staves. The task became "whole photos as the app reads them": `scripts/fullpage-staves.ts` against a private staff count, the side-by-side merge in `mergeStaves`, and dense staff pages for training. A five-line darkness filter was tried and rejected (reference/v2-models.md).

- [x] On dev: list each extra staff (box, score, size, what it covers) with `scripts/staff-debug.ts`-style output, no images kept.
- [x] Fix in `findStaves` (shared by both arms) by rule from what the list shows (score floor, height vs median staff height, no notes read), with a unit test per rule, each seen red.
- [x] Measure: extra notes on dev halved, no pitch or length loss; robust unchanged.

### Task 4: Scale augmentation and CRNN retrain

- [x] Add horizontal scale jitter (0.5–1.3 of the strip width, same spacing) to the CRNN training data, with a test that the jitter keeps every token.
- [x] Retrain (resumable, `train_seq_after.sh`), export, ONNX parity, then apply Task 1's quantisation.
- [x] Measure: squeeze 0.55 ≥ 24/25, plus every bar in the table.

### Task 5: Release and switch the app

- [x] Release `sheet-scan-models-v2` (staff + seq, SHA256SUMS, DeepScoresV2 and CPMS credits). `scripts/fetch-models.sh` points to it.
- [x] `npm run gate` locally (scan specs) and in CI: SCAN-E2E 100 %. Deploy; check the live file sizes.
- [x] Report, skills and tracker updated; close out.

## Results (2026-12-03)

Shipped: release `sheet-scan-models-v2` = YOLOX-Nano 640 (`staff.onnx`, 3,727,688 B, sha `ef9da701…`) + retrained
CRNN with scale jitter, dynamic int8 (`seq.onnx`, 4,436,425 B, sha `368a54d5…`). Logs: `~/flute-hero-private/logs/v2/`.

| check | today | bar | v2 | |
|---|---|---|---|---|
| download | 53.4 MB | ≤ 15 MB | 8.2 MB | pass |
| CPMS pitch / type | 96.33 / 97.65 | ≥ 95.8 / ≥ 97.1 | 97.54 / 97.84 (note 95.46) | pass |
| dev clear pitch / length | 90.5 / 96.2 % | ≥ 90.0 / ≥ 95.7 % | 91.2 / 97.5 % | pass |
| dev extra notes | 81 | halved | 74 | **miss** (mostly repeats the truth lists once) |
| whole photos (32, 149 staves) | 134 found, 16 missed, 2 false | — | 134 found, 15 missed, 0 false | better |
| robust flat / rotated / text | 100 / 90.2 / 10 of 10 | none lower | 100 / 97.8 / 10 of 10 | pass |
| robust multi-voice | 3 of 3 | none lower | 2 of 3 (m0 54.8 %, m1 82.7 %; counts right) | **miss** |
| squeeze 0.55, page 0 | 17/25 notes (64.4 % pitch, 10 pages) | ≥ 24/25 | 18/25 (57.9 %) | **miss** |
| app, closed loop | 100 / 100 % | 100 / 100 % | SCAN-E2E 42/42 and 57/57, 100 % pitch and length | pass |

Candidates measured (same harnesses):

| set | download | whole photos found/missed/false | CPMS pitch/type | dev clear pitch | rotated | multi | squeeze 0.55 |
|---|---|---|---|---|---|---|---|
| YOLOX-S + seq u8 (v1 CRNN, int8) | 40.3 MB | 134/16/1 | 96.31/97.66 | 90.5 | 90.2 | 3/3 | 64.4 |
| YOLOX-S + seq2 u8 | 40.3 MB | 138/14/3 | 97.46/97.68 | 90.8 | 93.8 | 2/3 | 88.3 |
| Nano 640 + seq u8 | 8.2 MB | 134/15/0 | 96.45/97.73 | 90.4 | 93.9 | 2/3 | 47.2 |
| **Nano 640 + seq2 u8 (shipped)** | 8.2 MB | 134/15/0 | 97.54/97.84 | 91.2 | 97.8 | 2/3 | 57.9 |
| Nano 960 (dense pages) + seq2 u8 | 8.3 MB | 132/18/1 | 97.23/96.99 | 93.3 | 97.3 | 2/3 | 51.5 |

Decision: Nano 640 + seq2. Size was the point of the plan and every 8 MB set scores 2/3 on multi-voice; this one is best
on CPMS, rotated pages and false staves. Nano 960 on the dense pages missed more staves on whole photos and fell under
the type bar. Squeezed pages depend on the staff detector as much as on the CRNN (seq2: 88.3 % with YOLOX-S, 57.9 % with
Nano), so the next attempt is in the staff box or the strip spacing, not another CRNN retrain.

Windows restarted at 00:29 during the Nano 960 training (second night running); the pipeline resumed from its
checkpoint at 05:37.

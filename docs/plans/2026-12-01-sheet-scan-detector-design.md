# Sheet scan, second spike: detector pipeline (design)

## Intent

A child photographs a printed school recorder sheet and gets a playable song. The first spike
(`docs/research/2026-12-01-sheet-scan-spike.md`) read 63% of pitches and was rejected. The survey
(`docs/research/2026-12-01-sheet-scan-survey.md`) found one published method measured on real phone photos
of monophonic music: Liu et al. 2023, 99.2% pitch and 96.9% type on 600 real photo lines. This spike
rebuilds that method and measures it on the same 19 family photos.

## Goals, non-goals, anti-goals

- Goal: a number. Pitch and length accuracy on the 19 photos with the existing harness, plus model size
  and inference time in onnxruntime-web.
- Decision bar (unchanged from design-decisions): 90% pitch on the clear single-staff photos. At or above
  it, a separate plan builds the in-app scanner (camera screen, correction editor, feature flag).
- Non-goals: the camera UI, the correction UX, multi-voice scores, handwritten music, the title OCR.
- Anti-goals: uploading photos anywhere, putting photos, CPMS or DeepScores data in the repo, any AGPL
  or non-commercial component in the runtime path (Ultralytics YOLO, homr, Zeus weights).

## Approaches

| approach | trade-off | decision |
|---|---|---|
| A. Detector pipeline (Liu et al.): staff detector, symbol detector, pitch from head position, note-type classifier, bar-sum repair | best real-photo evidence, robust to curl; larger model (10–30 MB) and more code | **chosen** |
| B. CRNN-CTC per staff crop, trained on renders + CPMS lines | 7 MB, simplest; 95% pitch only with real lines, depends on the staff finder that failed on angled photos | fallback if A is too slow on a phone |
| Cloud API or vision LLM | upload of copyrighted sheets, key server, 23–84% notation error | rejected in the survey |

## Decided

- Training runs on the family's RTX 4070 machine in a separate Claude Code session. The plan is written
  here and executed there.
- CPMS (https://github.com/itec-hust/CPMS) is used for training and evaluation by the owner's decision.
  The repo has no licence file. Docs cite the repo and state that fact. The data never enters this repo.
- Detector framework: YOLOX (Apache-2.0). Export ONNX. Inference in TypeScript via onnxruntime-node for
  the harness and onnxruntime-web for timing, the same API the app would use.
- Training data: DeepScoresV2 (dense), CPMS train split (910 lines), and Verovio renders of random
  recorder melodies with camera augmentation. Verovio is a data tool only, never shipped.
- Output type is the spike's `ScanNote`, so `scripts/sheet-scan-eval.ts` scores it unchanged.
- Model weights stay outside git during the spike (`~/flute-hero-private/models/`), recorded by sha256.

## Left to the builder

Class list details, image sizes, YOLOX-S vs YOLOX-Nano, augmentation strengths, epochs. Each choice is
recorded with its measured effect in the spike report.

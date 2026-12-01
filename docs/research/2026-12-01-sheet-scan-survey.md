# Sheet scan survey: how others read phone photos of music (2026-12-01)

Question: which existing products and published methods turn a phone photo of printed single-line music
into notes, and which of them fits Flute Hero (MIT, browser PWA, on-device, mid-range Android)?
Follows the spike in `2026-12-01-sheet-scan-spike.md` (63% pitch, 53% length on 19 family photos).
Web research only. Nothing was built or measured here.

## Recommendation

A second spike should copy the stave-aware pipeline of Liu et al. (2023). It is the only published
method measured on real phone photos of monophonic printed music. Trained without any real photos
(DeepScoresV2), it reads 99.2% of pitches and 96.9% of note types on 600 real photo lines. The 2026-12-01
spike's classical pipeline has the same shape: staff detection, notehead detection, pitch from the notehead
position against the staff lines. The difference is that Liu et al. use trained detectors for the staves
and the symbols, and a trained classifier for the note type.

Plan for that spike, in order:

1. Notehead and symbol detector: a small detector (YOLOX-S or similar, Apache-2.0) trained on
   DeepScoresV2 plus Verovio renders of recorder-range melodies with camera augmentation. Export to ONNX
   and run in onnxruntime-web.
2. Keep the classical staff finder from `spike/sheet-scan` for the staff-relative pitch step. Replace it
   only if staves are the measured failure.
3. Note type (length) from a small classifier on the head plus its stem/beam context, then a bar-sum
   repair against the time signature.
4. Score on the same 19 photos with `scripts/sheet-scan-eval.ts`. The revisit bar stays 90% pitch.

The open numbers are model size and phone latency. No venue reports them for a browser.

## The evidence that decides it

Liu et al., "A Stave-Aware Optical Music Recognition on Monophonic Scores for Camera-Based Scenarios",
Applied Sciences 13(16) 9360, 2023 (https://www.mdpi.com/2076-3417/13/16/9360). Test set: CPMS, 600 staff
lines photographed with phones from a printed sight-singing book (359 flat, 241 curved). Note accuracy
requires both pitch and type to be right.

| method | training data | pitch | type | note |
|---|---|---|---|---|
| CRNN-CTC (Calvo-Zaragoza end-to-end) | PrIMuS (clean renders) | 44.2% | 51.6% | 37.4% |
| CRNN-CTC | PrIMuS + 910 real photo lines | 95.1% | 96.7% | 92.0% |
| stave-aware pipeline | PrIMuS | 89.8% | 94.5% | 85.2% |
| stave-aware pipeline | PrIMuS + 910 real photo lines | 97.1% | 97.2% | 94.4% |
| stave-aware pipeline | DeepScoresV2 (no photos) | 99.2% | 96.9% | 96.3% |
| comb-filter staff method (classical) | none | 85.5% | — | — |

Components: YOLOX-S staff detector (576×576), FCOS with HRNetV2p-W18 symbol detector (600×1200),
RepVGG note-type classifier. Trained on GTX 1080 GPUs. No code or weights released. The paper states that
the CRNN loses accuracy on curved pages and the stave-aware pipeline does not.

Two conclusions follow. An end-to-end sequence model trained on synthetic data falls to 44% on real photos.
A detector pipeline trained on non-photo data reaches 99% pitch.

## Products (none publishes measured accuracy on phone photos)

| product | where it runs | third-party API |
|---|---|---|
| Flat.io / Opuscan | cloud, own model | yes: image → MusicXML, $0.10–0.33 per page, about 30 s, files kept 30 days by default |
| MuseScore NoteVision (2025-07) | cloud | no. Vendor claims about 95% |
| Soundslice | cloud | no |
| PlayScore 2, SmartScore NoteReader, Sheet Music Scanner, Newzik | not stated | no |

The one independent comparison (Scoring Notes, 2024-12,
https://www.scoringnotes.com/reviews/scanning-the-current-omr-landscape/) found three of six tools unusable
on a photo of a dense orchestral page. Every vendor fixes capture rather than recognition: alignment
guides in the camera view, automatic crop, flat page and even light, at least 8 MP. Flat.io is rejected for
the same reason as any cloud option: the sheets are copyrighted and the photos can show a child's name, and
a PWA cannot hold an API key without a server.

## Vision language models

- OmniScore-Bench (arXiv 2611.17870), monophonic excerpt to MusicXML on rendered and scanned images:
  notation error 23.5% for the best model (named GPT-6 Astra in the paper, not cross-checked), 46% for
  Claude Opus 5.5 and Gemini 4 Argon, 81–84% for Flash-class models.
- MusiXQA (arXiv 2506.23009): GPT-4o 4.0% on the OMR task. PaliGemma2 gave meaningless output.
- No small or browser VLM is known to read staff notation. Rhythm is the recurring failure.

Rejected: worse than the detector pipeline, needs upload, needs a key server.

## Open-source code and weights

| candidate | licence | fit |
|---|---|---|
| tf-end-to-end CRNN (Calvo-Zaragoza) | MIT code, TF1 weights | small (about 7 MB int8 estimated). 44% pitch on real photos without photo training data |
| Zeus (OmniOMR, Charles University) | MIT code, weights CC BY-SA or CC BY-NC-SA | 27 MB staff models. Weight licences need a decision |
| SMT camera-grandstaff | MIT, 85.5 MB | piano only, autoregressive |
| LEGATO 1 / 2 | MIT / Llama 3.2 | 430 MB / 1.9 GB, too large |
| homr, oemer, Audiveris | AGPL / MIT | ruled out in the spike |
| UVDoc dewarping | MIT, about 30 MB ONNX | optional step for curled pages |
| Tsai bootleg score (SheetMidiRetrieval) | MIT | classical notehead-vs-staff code, F = 0.89 on 1,600 phone photos (retrieval) |
| omr-jianpu (student) | Apache-2.0 | synthetic only: 33% pitch on 200 real photos, 66% after camera augmentation |

No OMR project runs in a browser (GitHub search, 2026-12-01).

## Data

- CPMS (https://github.com/itec-hust/CPMS): real phone photos, monophonic, labels per note
  `{x, y, pitch, duration}`. No licence file. Ask the authors before any use beyond private evaluation.
- DeepScoresV2: 255,386 rendered pages with symbol boxes. The licence must be checked before training.
- Tuggener et al., TISMIR 2024: augmentation with real paper textures raised detector AP on degraded
  real pages from 36.0% to 73.7%.

## Research venues

- WoRMS (International Workshop on Reading Music Systems, yearly), ISMIR, TISMIR, ICDAR.
- OMR Research bibliography: https://omr-research.github.io (BibTeX source is the usable index of WoRMS).
- Survey: Calvo-Zaragoza, Hajič, Pacha, "Understanding Optical Music Recognition", ACM CSUR 2020.
  It names camera capture as the hardest acquisition mode and does not call it solved.
- No camera-OMR competition ran 2020–2026. No venue reports an on-device or browser system with measured
  accuracy.

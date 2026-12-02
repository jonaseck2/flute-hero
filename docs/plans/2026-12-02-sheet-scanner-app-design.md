# Sheet scanner in the app (design)

Spike 2 passed (`docs/research/2026-12-01-sheet-scan-spike-2.md`): the sequence arm (staff detector + one
CRNN-CTC per staff strip) read 97.2 % of pitches on 5 frozen family photos. This puts it in the app so the
owner can test it on a phone.

Decided by the agent on 2026-12-02 after the owner said "Build it!" (no brainstorm round; each choice below
is reversible and logged in the scan log artifact).

## What the player does

1. Song entry → **Import** (the existing sheet) → **Photo of a sheet**. Android offers the camera or the
   gallery. No `capture` attribute: a gallery photo must work too.
2. The status line says "Reading the sheet…". The first time, it downloads the reader (about 54 MB) and
   says so. The browser cache keeps it.
3. The sheet lists each staff it found, "Line 1 · 14 notes", all on. Tapping one leaves it out. This is
   the cheap answer to the extra staves both arms read (about 120 extra notes on 185 in the test set): a
   lyric line or a title read as a staff can be dropped by hand.
4. **Listen** plays the result. **Open in editor** opens it in the existing note editor, where the player
   fixes notes and saves. Same path as a MIDI or MusicXML import.

The photo never leaves the phone. Models and inference run in the browser.

## Choices

| choice | picked | why | rejected |
|---|---|---|---|
| engine | sequence arm, `staff.onnx` fp32 + `seq.onnx` | test pitch 97.2 % vs 93.4 % | detector arm (kept on the branch for later); int8 staff (−5 pitch points) |
| where models live | GitHub release `sheet-scan-models-2026-12-02`, fetched into `dist/models/` by the deploy and gate workflows, sha-checked | weights stay out of git (owner decision); served same-origin | fetching release assets from the browser (no CORS on release downloads) |
| runtime | `onnxruntime-web/wasm`, one thread, lazy `import()` on first scan | the game's bundle does not grow; threads need cross-origin isolation Pages lacks | WebGPU (not faster in the spike timing) |
| correction | the existing editor | ships now | tap-to-fix on the photo (needs per-note positions the CRNN gives only roughly; Fable review risk) |
| rests, bars, metre | `scanSheetSeq` also returns the token stream; rests advance time; the bar lines give the metre (most common bar length among 2/4, 3/4, 4/4, 6/8) and the pickup | the spike's note list drops rests, which shifts every later note | 4/4 always |
| key | derived from the notes (`deriveKeySig`) | CRNN pitches are absolute | reading the key signature |
| switch | feature `sheetScan`, default on | closed-loop rule; owner tests it now | — |

## Verification

Closed loop, no human: a sheet rendered with Verovio from a public-domain library song (committed PNG,
clean and photo-like versions) goes through the real file input in Playwright, through the same browser
runtime, into the editor. The test aligns the saved notes with the library song and asserts ≥ 90 % pitch,
printing the number. CI downloads the models, so the test runs there. Human checks: a real phone photo
of a real sheet (tracker rows 64–65).

## Out

Tap-to-fix on the photo, multi-voice choice, title OCR, offline caching of the models (the PWA plan),
the detector arm in the app.

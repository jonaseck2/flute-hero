# Sheet Scanner in the App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** On the phone, a player photographs a printed recorder sheet from the import sheet, gets the notes read on the device, drops any line read by mistake, listens, and opens the song in the editor to fix and save it.

**Scope:** In: the spike-2 scanner code onto `main` (`src/scan`, `src/scan2`, `tests/scan2`, `scan-train/`, `scripts/`), the token stream to a song (rests, bars, metre, pickup), a lazy browser runtime, models fetched from the GitHub release by the deploy and gate workflows, the photo field in the import sheet with staff toggles, feature `sheetScan`, origin `scan`, a closed-loop e2e on rendered sheets. Out: tap-to-fix on the photo, the detector arm in the app, title OCR, multi-voice choice, offline caching of the models, retraining (extra staves and scale augmentation stay on the roadmap).

**Verification:** `npm run gate` exits 0 locally (with `public/models/` filled by `scripts/fetch-models.sh`) and in CI. Closed loop without a human: `e2e/scan.spec.ts` uploads `e2e/fixtures/scan-*.png` (Verovio renders of the library song "Blinka lilla stjärna", clean and photo-like) through the real file input, opens the result in the editor, saves it, aligns the saved notes with the library song and prints `SCAN-E2E <fixture> pitch x% notes n/m`; it asserts pitch ≥ 90 % on each. A unit test proves the guard: the e2e alignment helper scores a song with 3 of 30 pitches changed at 90 %. Feature off: no photo field. **Prerequisites:** release `sheet-scan-models-2026-12-02` exists with `staff.onnx`, `seq.onnx` and `SHA256SUMS` (done 2026-12-02); the workflows get `GH_TOKEN: ${{ github.token }}` for `gh release download` (public repo). Human check later: a real phone photo of a real sheet (tracker rows 64–65).

**Architecture:** `scanSheetSeq` (spike code, unchanged scoring) also returns its tokens per staff. A pure `src/scan2/toSong.ts` turns chosen staves' tokens into an `ImportLine` and through `toImportedSong` into a song. `src/scan2/runtime.ts` is imported only with `import()`: it loads `onnxruntime-web/wasm`, fetches `./models/staff.onnx` and `./models/seq.onnx` with progress, decodes the photo to gray and runs the scan. A small Vite plugin copies the ort wasm files to `dist/ort/`.

**Tech Stack:** Existing, plus `onnxruntime-web` moved to `dependencies`. Verovio and resvg only in `scan-train/` for the fixture render.

**Spec:** [2026-12-02-sheet-scanner-app-design.md](2026-12-02-sheet-scanner-app-design.md). Facts: `.claude/skills/sheet-scan/SKILL.md`.

## Global Constraints

- The photo never leaves the device. No request to anything but the app's own origin.
- `base: './'` stays. Models at `./models/`, ort files at `./ort/`. `public/models/` is gitignored.
- The game's main bundle must not import `onnxruntime-web`: the e2e checks the main chunk has no `InferenceSession`.
- Feature id `sheetScan`, default on. Off: no photo field, no runtime import.
- English strings in `src/i18n/en.ts`. 360 px portrait.

---

### Task 1: Scanner code onto the branch

- [x] `git checkout origin/spike/sheet-scan-2 -- src/scan src/scan2 tests/scan2 scan-train scripts e2e/scan-timing.spec.ts scan-timing.html package.json package-lock.json vite.config.ts`; move `onnxruntime-web` to `dependencies`; `npm ci`.
- [x] `npx tsc --noEmit` and `npx vitest run` green (private-fixture tests skip when absent).

### Task 2: Tokens to a song

- [x] `scanSheetSeq` returns `tokens: { staff: number; tok: string }[]` as well (notes unchanged).
- [x] `src/scan2/toSong.ts`: `scanToLine(tokens, staves)` → `ImportLine` (rests advance time; bar positions give the metre among 2/4, 3/4, 4/4, 6/8 by most common bar length, else 4/4, and the pickup); `scanToSong` → `toImportedSong(line, title, 'scan')`. Add `'scan'` to `SongOrigin`, `SONG_ORIGINS` and the editor's imported-origin check.
- [x] Tests: 3/4 with a one-beat pickup; a rest shifts later notes; dropping a staff drops its notes; each seen red with the logic stubbed.

### Task 3: Browser runtime and models

- [x] `scripts/fetch-models.sh`: `gh release download sheet-scan-models-2026-12-02 -p staff.onnx -p seq.onnx -p SHA256SUMS -D public/models --clobber` then `sha256sum -c --ignore-missing`. Gitignore `public/models/`. Both workflows run it before the build.
- [x] ~~Vite plugin copies the ort wasm files~~ Not needed: Vite 8 emits `ort-wasm-simd-threaded-*.wasm` from the `onnxruntime-web/wasm` bundle's `new URL(..., import.meta.url)` by itself (`dist/assets/`, 14.8 MB, lazy).
- [x] `src/scan2/runtime.ts`: `scanPhoto(file, onProgress)` → `{ staves: { staff, notes }[]; tokens }`; decode with `createImageBitmap(file, { imageOrientation: 'from-image' })`, long side ≤ 4032, luma gray.

### Task 4: Photo field in the import sheet

- [x] Feature `sheetScan` in `src/features.ts` and `en.features`.
- [x] Import sheet: "Photo of a sheet" input (`accept="image/*"`), status lines (downloading once, reading, found n lines, nothing found), one toggle per staff ("Line 1 · 14 notes", all on), song rebuilt on toggle; Listen and Open as today; title "Scanned sheet".

### Task 5: Closed-loop e2e

- [x] `scan-train/render_fixture.py` renders "Blinka lilla stjärna" from the library to `e2e/fixtures/scan-clean.png` and a photo-like version (3° turn, grey paper, blur) `scan-photo.png`, ≤ 400 KB each.
- [x] `e2e/scan.spec.ts` (imports `test` from `./base`): upload, wait, open, save, align, print `SCAN-E2E`, assert ≥ 90 %; feature off → no photo field; the main chunk has no `InferenceSession`. Skips when `public/models/seq.onnx` is absent.
- [x] The alignment helper's unit test (3 of 30 changed → 90 %), seen red with the helper broken.
- [x] `npm run gate` green; record the `SCAN-E2E` numbers in this plan.
  - `SCAN-E2E scan-blinka.png pitch 100.0% length 100.0% notes 42/42 lines 3 timeSig 4/4 (want 4/4)`
  - `SCAN-E2E scan-joy-photo.jpg pitch 100.0% length 100.0% notes 57/57 lines 4 timeSig 2/4 (want 2/4)`
  - Guard proven: every pitch +2 in `scanToLine` → blinka 45.2 %, test fails. `scoreScan` with the pitch divided by
    the read count instead of the expected count → its unit test fails.
  - On the GPU machine: typecheck clean; unit 1541 passed, 5 skipped with no private models (as CI); with them,
    `tests/loop/follow.loop.test.ts` (from `main`) times out at 5 s under the scan tests' CPU load and passes alone.
    e2e: scan specs 4/4; fake-microphone game specs fail at random on this machine (branch 17, `main` 11 the same
    hour, a rerun of the branch-only six: 5 different failures). CI is the clean check (sheet-scan skill).

### Task 6: Deliver

- [x] Merge to `main`, push, watch the gate and deploy runs go green, check `https://jonaseck2.github.io/flute-hero/models/seq.onnx` answers 200.
  - Merge 37f01de: deploy green; gate red only on two `tests/loop/` 5 s timeouts that kept `main` red since 2026-12-01
    (a4b8398 onwards). Fixed by `testTimeout: 30_000` (a4d3d6f). Gate run 46964601980 on a4d3d6f: **exit 0** —
    unit 102 files passed, 2 skipped (1541 tests passed, 5 skipped); e2e 76 passed, 1 skipped;
    `SCAN-E2E scan-blinka.png pitch 100.0% length 100.0% notes 42/42 lines 3 timeSig 4/4`,
    `SCAN-E2E scan-joy-photo.jpg pitch 100.0% length 100.0% notes 57/57 lines 4 timeSig 2/4`; budget `OK: 5729 <= 6000`.
  - Live: `seq.onnx 200 17546853`, `staff.onnx 200 35850528` (byte-exact release sizes).
- [x] Skills: `sheet-scan` (in-app path, fetch script), `design-decisions` (scanner shipped, choices). Tracker rows 64–65 point at the live app (revision 58; row 47 Done). Close out.

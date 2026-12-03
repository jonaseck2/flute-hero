---
name: sheet-scan
description: Use when working on sheet-music scanning (OMR), scan-train, the GPU machine, DeepScoresV2, CPMS or Verovio renders in flute-hero
---

# Sheet scan facts

Facts learned while running spike 2 (`docs/plans/archive/2026-12-01-sheet-scan-detector.md`; code on branch
`spike/sheet-scan-2`: `scan-train/`, `src/scan2/`, `scripts/`). The product decision
lives in `design-decisions`; the numbers live in `docs/research/2026-12-01-sheet-scan-spike-2.md`.

## GPU machine (Windows host + WSL2)

- RTX 4070 Ti SUPER, 16 GB. Work happens in WSL2 Ubuntu, user `devcontainers`, **no sudo** (password unknown).
  Everything is user-space: `uv` and `gh` in `~/.local/bin`, Node 22 in `~/node/bin`.
- **One Python env for everything:** `~/scan-venv-root/.venv` (Python 3.11, torch 2.6.0+cu124, verovio,
  resvg-py, opencv, pytest, YOLOX). Run `scan-train` tests as `$V -m pytest` from `scan-train/`.
  (`uv run` in `scan-train/` also works for the non-torch tests; it has no torch.)
- **YOLOX** (Apache-2.0) source at `~/tools/YOLOX`, on the venv path via `site-packages/yolox-src.pth`.
  `pip install -e` fails: no C++ compiler and no sudo. ⚠️ YOLOX's "fallback" to pycocotools does **not**
  happen: `COCOeval_opt` imports fine and JIT-compiles on first eval, raising `RuntimeError` (Ninja), which
  kills training at the first eval epoch while `train.py` still exits 0. The exp files set
  `yolox.layers.COCOeval_opt = pycocotools COCOeval`; `train_all.sh` checks the log for
  "Exception in training" and for `best_ckpt.pth`.
- **YOLOX vs torch 2.6:** `tools/export_onnx.py` calls the removed `torch.onnx._export` — use
  `scan-train/export_yolox.py` (public `torch.onnx.export`, decode in graph, input `images`, output `output`).
  YOLOX checkpoints hold numpy scalars, which `torch.load`'s new `weights_only=True` default refuses: load
  our own checkpoints with `weights_only=False` (or `TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD=1` for YOLOX tools).
- Repo clone `~/flute-hero`, spike worktree `~/flute-hero-scan2` (branch `spike/sheet-scan-2`). Private data under
  `~/flute-hero-private/` (photos, `raw/`, `data/`, `models/`) — never in git.
- **Driving WSL from Claude's Git Bash:** prefix `MSYS_NO_PATHCONV=1`, or `/mnt/c/...` gets rewritten. `$VAR` inside
  `wsl -- bash -c '...'` is expanded too early (empty). Put the commands in a script under the session scratchpad
  and run `wsl -d Ubuntu -- bash /mnt/c/Users/JONASA~1/.../script.sh`. Read/Write/Edit work on
  `\\wsl.localhost\Ubuntu\home\devcontainers\...`. ⚠️ An inline `rm -rf $P/x` becomes `rm -rf /x` this way
  (happened, harmlessly). Any command with a variable goes in a script that checks it is set (`set -u`).
- **Long jobs die with the machine.** On the night of 2026-12-01 both trainings died about 2 minutes in,
  and the logs simply stop. The owner reported "Windows might have restarted"; again on 2026-12-03 at 00:29 ("Windows restarted again"). The cause is unconfirmed (reading
  the Windows event log was refused). Run training only through `scan-train/train_all.sh`: it is resumable
  (step markers in `~/flute-hero-private/logs/steps/`, YOLOX `--resume` from `latest_ckpt.pth`). Start it
  detached (`setsid nohup bash train_all.sh > logs/pipeline.log 2>&1 < /dev/null &`), and keep one Claude
  background session attached that waits for the next step marker (WSL may stop a distro with no attached
  session). After a restart, just launch it again.
- `gh auth login` device flow hangs (it launches snap Firefox). `gh auth login --with-token` worked.
- Git identity in WSL is the owner's own (set by the owner). Don't borrow it with `git -c` from another clone, and
  don't read credentials out of a helper; both were refused.
- The tarball from the Mac carries `._*` AppleDouble files and a top-level folder: extract, flatten, delete `._*`.

## Datasets

- **DeepScoresV2 dense** (Zenodo 4012193, 0.74 GB, CC BY 4.0). `cat_id` is `[deepscores id, muscima++ id]`;
  use slot 0. There is a `staff` class (id 135) with one box per staff. There is **no bar-line class** in
  either set, so `barline` can only come from synthetic renders. No val split: we take every 10th train image.
- **CPMS** (github.com/itec-hust/CPMS, no licence file, used by the owner's decision). `semantic/test` has 600
  line images (`-1`/`-2` suffix, 300 each), each with a `.semantic` token sequence (`note-F#4_quarter`,
  `note-D5_half.` dotted, `barline`, `gracenote-...`). **No note positions** in the line images; positions
  exist only in `label/*.json` for the 60 whole-page photos (x, y = top-left of the head box; duration index
  0 whole … 9 thirty-second). No flat/curved split is recorded anywhere. Defects: `training/91103007-9` has no
  label; one test label glues two notes (`...thirty_secondnote-B4...`); 4 notes end in `_fermata`.

## Verovio rendering (6.4.1, Python)

- `svgBoundingBoxes` gives **empty** `<g class="... bounding-box">` groups: useless for labels.
- Every glyph is a `<use xlink:href="#EXXXX-...">` of a SMuFL code point, so the class comes from the code:
  E0A2/E0A3/E0A4 whole/half/black head, E4E3–E4E7 rests whole…16th, E262/E260/E261 sharp/flat/natural,
  E080–E089 time-sig digits 0–9, E050 G clef. Dots are `<ellipse>` in `g.dots`; bar lines and stems are
  `<path>` in `g.barLine` / `g.stem`.
- All drawing uses `currentColor` (root `color="black"`), no hard-coded colours. So a label pass can set the
  root colour to white and give each target group its own `color`, then read boxes from pixels.
- There is one `g.staff` **per measure**, each with its own five line segments: merge segments with the
  same vertical extent to get one staff box per system staff.
- `g.staff` holds the five line paths **and** the layers (notes, stems), so colouring a staff group colours
  its notes too unless the child groups are reset.
- Key-signature accidentals are `g.keyAccid` inside `g.keySig`; time signature digits are two `<use>` in one
  `g.meterSig`.
- Lyrics (`g.syl`) and chord symbols (`g.harm`) are `<text>` in Times/serif. `resvg-py` rasterises the SVG.

## Pipeline decisions (spike 2)

- **Stage 0 deskew** (`scan-train/deskew.py`, TS twin in `src/scan2`): projection-profile search of dark
  pixels over +-12 deg, 0.5 then 0.05 deg steps; recovers a known rotation within 0.3 deg. Added because
  upright staff boxes on a page rotated ~9 deg cover half the neighbouring staff (seen in the synth overlays).
  Training pages go through the same deskew, moving the camera's edge sample points (not boxes) so boxes
  stay tight. Rotating an axis-aligned box always inflates it.

- **Strips** (`strips.py`): line spacing 12 px, height **160** px (the plan's 128 can't hold 4 spacings of
  margin; YOLOX needs multiples of 32), centred on the staff, at most 1024 wide, wider staves tiled with
  128 px overlap. Spacing (`estimate_spacing`) is the **run-length** mode: most common start-to-start
  distance of consecutive dark runs per column, adaptive threshold (31, 15), range 4..min(60, box h/2).
  ⚠️ The first version (row-darkness autocorrelation, range from box h/4) failed on real photos: dense beams
  pull it to lag 3, and phone-photo staff boxes are loose (65..243 px for one 23 px spacing). It also
  silently dropped 37% of the synthetic training staves (out-of-range spacing -> skipped), the blurred,
  shadowed ones. Measured on 194 CPMS staves: 0% off their page median (old: 39%). Judge any spacing change
  by per-page agreement on CPMS, not on clean renders.
  Crop with a white border, then area resize. The TS twin must match.
- **YOLOX settings:** mosaic, mixup, HSV off for both. Mosaic rescales strips and breaks the 12 px spacing.
  The symbol detector has flip off (a mirrored sharp or digit is another symbol). Inputs are letterboxed
  top-left with value 114, BGR, raw 0–255 (`legacy=False`). Strips are never rescaled (r = 1).
  Export with `--decode_in_inference` so ONNX outputs decoded boxes.
- **DeepScoresV2 bar lines** are labelled by rule in `build_yolo_data.ds2_barlines`: a column dark (< 170;
  DS2 anti-aliases thin lines) over >= 90% of the staff height that touches no **raw** DS2 annotation.
  Masking with our converted classes only was wrong: stems are dropped there and became bar lines.
- **Note-type crops** (`notetype.py`): 4 spacings left and right, 5 above and below, in the strip, resized to
  64x48; input `(255 - px) / 255`. CPMS line images can't give crops (no positions).
  **Rejected: crops from CPMS `label/*.json` page photos.** Their x, y are in an undocumented downscaled
  frame (label extent ~1100 x 1760 on 3024 x 4032 photos; best-fitting scale wanders 2.2..2.4 per page),
  so label points miss the heads. Review Focus 4 (half vs quarter) is measured instead by the type
  confusion that `scripts/cpms-eval.ts` prints over pitch-aligned notes of the 600 real CPMS lines.

- **TypeScript twins** live in `src/scan2/`, tests in `tests/scan2/` (`vite.config.ts` includes only
  `tests/**`; `npx vitest run tests/scan2`). `image.ts` has an exact cv2 INTER_AREA port; Python `round()`
  (half to even) is ported as `roundHalfEven`. Parity vs Python fixtures (`make_parity_fixtures.py`):
  skew 0.000 deg, spacing 0.0000 px, strips mean |diff| <= 0.007. `letterbox` returns `{data, r}`;
  YOLOX scales **up** as well as down (r = min(H/h, W/w), no cap at 1). Pitch logic takes
  `Sym = {name, x, y}`; key signature = accidentals between clef and the first head or time signature.

- **One-line crops need padding, sides included.** The staff detector learned staves with page margins around
  them. On tight one-staff crops (CPMS lines, 2864x~210) top/bottom padding found a staff on 454 of 600; a staff
  touching both side edges is not a staff to it. `pad_to_aspect` / `padToAspect` also add 5% of the width on
  each side, but only for line crops (w/h > 4): 598 of 600. On a wide page (2842x1327) the side margin shrank
  the page in the 640 px input and a short second staff (~12 px tall there) was missed. Padding colour = edge
  median (a 90th-percentile colour was worse: 29 of 100 good lines lost). Both arms go through `findStaves`
  in `src/scan2/scan.ts`, so they share crop, deskew, padding, staves and strips.
- **Staff boxes that overlap vertically are one staff split in two** (`mergeStaves`): two boxes at 0.47/0.42
  over one staff read every note twice. Real staves never overlap.
- **Key signature** (`keyZone`, `voteKey` in `scan.ts`): the first key accidental sits 3.0-3.7 spacings after
  the clef's centre on printed sheets; the first rule (3.4) dropped a correctly detected sharp on 13 of 19
  dev photos. Now up to 5, later ones within 2.2. One key per song, voted over staves, ties to more
  accidentals. Debug with `scripts/key-debug.ts` (prints the first symbols per staff, no image).
- **Staff-line model** (`staffLines` in `pitch.ts`): pass the known spacing (strips: 12). Guessing it from
  the box (h/4) fails on loose or tilted boxes. Per 4-spacing band, a comb score for every top-line row; one
  Viterbi track through the bands (step up to 1 spacing per band, cost 0.5); piecewise-linear between bands.
  A straight fit was off by up to 7 semitones along a staff. Limit: a beam stretch of ~24 spacings that makes
  a shifted comb score higher still pulls the track a line off (test covers 12). Settings are within noise on
  the 14 dev pages; CPMS and the rotated fixtures decided. ⚠️ Raising the cost to 0.8 dropped dev to 82.9%.
- **Rejected, with numbers:** `followStrip` (cut each column around a staff tracked on the page; flag
  `FOLLOW_STAFF`): +0.2 CPMS, +2.6 rotated, but on one dev page the page track locked onto sixteenth beams
  (100% -> 69%). **Bar-sum repair** (`BAR_REPAIR`): dev length 90.3% -> 95.1% and CPMS type 85.5% -> 93.2%
  with it OFF; gating it on a detected time signature was still worse (94.8%). A missed bar line or rest makes
  it "fix" correct notes. If either comes back, re-measure on both sets.
- **Int8:** symbol and note-type models lose nothing (CPMS 96.72% vs 96.76%); the staff detector loses ~5
  points of pitch (boxes move). "Mixed" set = fp32 staff + int8 others, 45.6 MB.
- **CRNN training:** batch by width (`width_batches`, 16x1024 padded columns) AND
  `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` (set in `train_seq_after.sh`). Random batches padded to
  the 2-3k px CPMS lines overflowed 16 GB; bucketing alone ran 2 epochs, then the caching allocator's
  fragmentation over varying widths filled the card again. WSL then spills VRAM to system memory silently:
  `nvidia-smi` says 100% busy but power is low (~80 of 285 W) and memory full. Fixed: 8.3 GB, ~168 W,
  151 s per epoch (was 40 min).
- **Debug helpers** (`scripts/`): `cpms-diag.ts` (staves found, pitch-diff histogram, worst lines),
  `staff-debug.ts` / `symbol-debug.ts` / `robust-diag.ts` (synthetic fixtures), `strip-debug.ts` (writes
  strips with the fitted lines as PGM; family photos: preview in the scratchpad only, delete after).
  A run of notes off by the same +2..+7 semitones = the line model a line off; a drift that grows = the
  staff leaving the strip.
- **Sequence arm** (plan `docs/plans/archive/2026-12-02-sheet-scan-seq-arm.md`, after the Fable review): CRNN-CTC
  on the same strips (`seq_model.py`, `src/scan2/seq.ts`), tokens `bar`, `r_<type>[.]`, `n<midi>_<type>[.]`
  in `seq_tokens.VOCAB` order (371 + blank; both sides test the same anchors). CPMS 32nds map to sixteenth.
  **Result: the chosen arm** (test pitch 97.2% vs 93.4%; report has both). Weights `models/seq.onnx`
  (sha `5c1f15c9…`, best epoch 12 of 30, 50/50 ONNX parity). It reports `keySig: 0` by design: pitches
  are absolute, so the harness's "key right" column is meaningless for it. **Weakness:** horizontally
  squeezed strips (0.55 width relative to spacing) lose notes (17/25; detector arm 25/25). The timing page's
  3000x4000 stretch of the landscape fixture triggers it, so its seq note count is not a bug.
  **Licence:** trained on CPMS lines (no licence). Owner decision 2026-12-02: ship as is, citing
  github.com/itec-hust/CPMS. All seven v1 models are in GitHub release `sheet-scan-models-2026-12-02`; the app uses `sheet-scan-models-v2` (see v2 below).
- **Extra notes, both arms:** ~120 extra on 185 test notes; one Genom eld photo (6ac2b19d) yields 6 staves in a
  1-song crop. Shared stage = staff detection/crop. Fix on the dev set only.
- **Robustness for either arm:** `npx tsx scripts/robust-eval.ts --engine detector|seq` (same fixtures and
  scoring as `tests/scan2/robust.test.ts`, which guards the detector arm only).
- **Gate on the GPU machine:** game e2e specs fail there on `main` too (10 at merge-base a4b8398, rerun idle;
  fake-recorder timeouts, a 362 px row vs 360). Not a branch regression; CI is the clean check.
  `vite preview` needs `npm run build` first in a fresh worktree.
- **Evaluation sets:** `--set dev` = the 19 spike-1 photos (reused, not clean); `--set test` = 5 photos frozen
  2026-12-02, cases and truth in `~/flute-hero-private/testset/`; all truths checked by the owner (the labels
  in the family songs artifact are reading-confidence markers, not "unchecked"). Run the test set once per
  arm, at the end. Never tune on it. **Spent on 2026-12-02 by both arms** (logs `test-detector.txt`,
  `test-seq.txt`); a new clean test set needs new photos.
- **WSL from Git Bash:** `wsl -d Ubuntu -- bash -lc '...$VAR...'` gets `$VAR` expanded by Git Bash first
  (syntax errors, empty paths). Write a script to the scratchpad and run `wsl -d Ubuntu -- bash /mnt/c/...`.

## v2 models (size, whole photos, squeezed pages)

- Facts and rejections: `reference/v2-models.md`. Key: CRNN int8 4.44 MB is lossless; the app reads WHOLE photos,
  where the risk is missed staves (dense pages, top staff under a title), measured by `scripts/fullpage-staves.ts`.

## In the app (plan `docs/plans/archive/2026-12-02-sheet-scanner-app.md`)

- Path: `importSheet.ts` photo field → `import('../scan2/runtime')` (`scanPhoto`: `onnxruntime-web/wasm`, one thread,
  `./models/{staff,seq}.onnx`, photo long side ≤ 4032, cv2 luma) → `scanSheetSeq(...).tokens` → `scan2/toSong.ts`
  (`scanStaves`, `scanToLine`, `scanToSong` → `toImportedSong(..., 'scan')`).
- Models: `scripts/fetch-models.sh` puts `staff.onnx` + `seq.onnx` from the release into `public/models/`
  (gitignored, sha-checked); deploy and gate workflows run it with `GH_TOKEN`. Locally:
  `SCAN_MODELS_DIR=~/flute-hero-private/models scripts/fetch-models.sh`. Release assets have no CORS, so the browser
  never fetches them from the release.
- Vite 8 emits the ort `.wasm` itself from `onnxruntime-web/wasm` (no copy plugin, no `wasmPaths`). The main chunk
  must not contain `InferenceSession` (e2e guard).
- Closed loop: `e2e/scan.spec.ts` on `e2e/fixtures/scan-*.{png,jpg}` (render: `scripts/dump-library-song.ts` →
  `scan-train/render_fixture.py [--photo]`; songs without a pickup only). Prints `SCAN-E2E`; skips without
  `dist/models`. First run: 100 % pitch and length on both.
- Unit runs on the GPU machine: with `~/flute-hero-private` present the scan2 model tests run and load the CPU, and
  `tests/loop/follow.loop.test.ts` can time out at 5 s; it passes alone. `HOME=/tmp/nohome npx vitest run` = CI's view.

## Testing gotchas

- **Stale bytecode in mutation tests.** A same-size mutation (`+` -> `-`) restored with `cp` in the same
  second keeps running the mutant from `__pycache__`, so the "restored" run still fails. Run mutation checks
  with `PYTHONDONTWRITEBYTECODE=1`, or delete `__pycache__` before the restored run.

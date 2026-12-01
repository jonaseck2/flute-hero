---
name: sheet-scan
description: Use when working on sheet-music scanning (OMR), scan-train, the GPU machine, DeepScoresV2, CPMS or Verovio renders in flute-hero
---

# Sheet scan facts

Facts learned while running spike 2 (`docs/plans/2026-12-01-sheet-scan-detector.md`). The product decision
lives in `design-decisions`; the numbers live in `docs/research/2026-12-01-sheet-scan-spike-2.md`.

## GPU machine (Windows host + WSL2)

- RTX 4070 Ti SUPER, 16 GB. Work happens in WSL2 Ubuntu, user `devcontainers`, **no sudo** (password unknown).
  Everything is user-space: `uv` and `gh` in `~/.local/bin`, Node 22 in `~/node/bin`.
- CUDA torch venv: `~/scan-venv-root/.venv` (Python 3.11, torch 2.6.0+cu124). The `scan-train/` project has its
  own env via `uv run` (no torch unless added).
- Repo clone `~/flute-hero`, spike worktree `~/flute-hero-scan2` (branch `spike/sheet-scan-2`). Private data under
  `~/flute-hero-private/` (photos, `raw/`, `data/`, `models/`) — never in git.
- **Driving WSL from Claude's Git Bash:** prefix `MSYS_NO_PATHCONV=1`, or `/mnt/c/...` gets rewritten. `$VAR` inside
  `wsl -- bash -c '...'` is expanded too early (empty). Put the commands in a script under the session scratchpad
  and run `wsl -d Ubuntu -- bash /mnt/c/Users/JONASA~1/.../script.sh`. Read/Write/Edit work on
  `\\wsl.localhost\Ubuntu\home\devcontainers\...`. ⚠️ An inline `rm -rf $P/x` becomes `rm -rf /x` this way
  (happened, harmlessly). Any command with a variable goes in a script that checks it is set (`set -u`).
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

## Testing gotchas

- **Stale bytecode in mutation tests.** A same-size mutation (`+` -> `-`) restored with `cp` in the same
  second keeps running the mutant from `__pycache__`, so the "restored" run still fails. Run mutation checks
  with `PYTHONDONTWRITEBYTECODE=1`, or delete `__pycache__` before the restored run.

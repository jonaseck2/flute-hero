# Flute Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two children practise their recorder songs on their own Android phones. The game listens through the microphone, shows the expected note beside the note they played, and lets the family record, recognise and share songs.

**Scope:** In: everything in the design spec, the GitHub Pages deploy, the CI gate, and a test run on a real phone. Out: the spec's non-goals (fingering diagrams, a note editor, accounts, alto/tenor/bass, profiles, polyphony).

**Verification:** `npm run gate` exits 0. It runs typecheck, unit tests, build and the Playwright end-to-end tests, and CI runs the same command. The e2e suite proves two things with a fake microphone: a synthesised melody completes Practice with 3 stars, and recording that melody produces a recognition prompt. Prerequisites: Node 22, `npx playwright install chromium`. Delivery adds two human checks: the pitch test page passes on a child's phone (Task 1), and the deployed game is played once on that phone (Task 13).

**Architecture:** Pure TypeScript modules (pitch detection, note tracking, quantising, matching, codec, game engines) have no DOM access and are unit-tested in Vitest. A thin browser layer (microphone, synthesiser, canvas renderer, screens) wires them together and is tested end to end with Playwright and Chromium's fake audio capture.

**Tech Stack:** Vite 6, TypeScript 5 (strict), Vitest 3, Playwright 1.5x, Canvas 2D, Web Audio. No runtime dependencies.

**Spec:** [docs/plans/2026-11-30-flute-hero-design.md](2026-11-30-flute-hero-design.md)

## Global Constraints

- Written pitch everywhere. `written = sounding − 12`. Range C4 (60) to D6 (86).
- YIN settings: buffer 2048, threshold 0.12, search 400–2600 Hz, RMS gate −45 dBFS. `getUserMedia` with `echoCancellation`, `noiseSuppression` and `autoGainControl` all `false`.
- A note counts as played after the same MIDI note holds for 80 ms. A recorded note shorter than 80 ms is dropped.
- Repeated-note onset: the level drops ≥ 6 dB below its running peak and rises again within 150 ms.
- Note beats lie on a 1/12-beat lattice. The quantiser picks per beat between a 1/4 grid and a 1/3 grid.
- Play along: tempo factor 0.5–1.2, timing window ±250 ms.
- Stars: 1 for finishing, 2 at first-try ratio ≥ 0.70, 3 at ≥ 0.90.
- Never red, no fail sounds, no "game over". An improvement note appears only when the result went up.
- All UI strings are Swedish and live in `src/i18n/sv.ts`. Lane letters: C D E F G A B (B, not H). Sharps F♯/G♯ in lanes and "Fiss"/"Giss" in hints.
- `localStorage` key `flute-hero.v1`. Every access is wrapped in `try/catch`.
- Share links use the URL fragment `#song=<base64url>`.
- Library songs are public domain only. Copyrighted sheets are never transcribed or committed. The sheet photos are not committed.
- Layout: portrait first at 360 px width. Screen Wake Lock is held while a song plays.
- Vite `base: '/flute-hero/'`.

## Review Focus

1. **Microphone permission denied or no microphone.** The player sees a Swedish explanation and a "try again" button, never a blank screen. Test: Task 10, `micErrorMessage`.
2. **Broken or truncated share link.** `decodeSong` returns `null`, and the app shows "Länken fungerade inte" on the song list. Tests: Task 8, plus an e2e step in Task 12.
3. **A recording with no notes or one note** (silence, a cough). The record screen says "Vi hörde inga toner – försök igen" and offers no Save. `estimateBpm` and `quantize` accept 0 and 1 notes. Test: Task 6.
4. **Storage disabled or full.** `createStore` reports `persistent: false`, saving never throws, and the game keeps working in memory. Test: Task 8.
5. **Detections outside the recorder range** (low room noise, a whistle). MIDI outside 60–86 is treated as no pitch, so it never lights a lane or counts as wrong. Test: Task 3.

---

## File structure

```
index.html, pitch-test.html        Vite pages (game, real-device pitch test)
vite.config.ts, tsconfig.json, package.json, playwright.config.ts
src/audio/yin.ts                   YIN pitch detector (pure)
src/audio/pitch.ts                 rmsDb, freqToWritten (pure)
src/audio/tracker.ts               NoteTracker: hold filter, dip onsets, range filter (pure)
src/audio/mic.ts                   getUserMedia + AnalyserNode frame source (browser)
src/audio/synth.ts                 Listen playback and metronome clicks (browser)
src/song/types.ts                  Note, Song, TimeSig, Mode, Result
src/song/noteNames.ts              laneLabels, hintName (pure)
src/song/notation.ts               parseMelody: compact text → Note[] (pure)
src/library/songs.ts               LIBRARY: Song[]
src/record/segment.ts              Frame[] → RawNote[] (pure)
src/record/quantize.ts             estimateBpm, quantize (pure)
src/match/matcher.ts               matchSong, adoptLibrary (pure)
src/share/codec.ts                 encodeSong, decodeSong (pure)
src/storage/store.ts               createStore over a Storage (pure, injectable)
src/game/score.ts                  stars (pure)
src/game/feedback.ts               hint (pure)
src/game/practice.ts               Practice engine (pure)
src/game/playalong.ts              PlayAlong engine (pure)
src/i18n/sv.ts                     Swedish strings
src/ui/*.ts                        router, screens, canvas renderer, wake lock
src/main.ts                        entry
tests/**/*.test.ts                 Vitest
e2e/*.spec.ts, e2e/make-wav.ts     Playwright + WAV generator
.github/workflows/gate.yml         CI gate (modified)
.github/workflows/deploy.yml       Pages deploy
.claude/skills/recorder-audio/SKILL.md   environment facts (knowledge capture)
```

---

### Task 1: Scaffold, YIN, pitch test page, CI and deploy, real-phone check

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` (placeholder "Flute Hero"), `pitch-test.html`, `src/pitch-test.ts`, `src/audio/yin.ts`, `src/audio/pitch.ts`, `tests/audio/yin.test.ts`, `tests/audio/pitch.test.ts`, `tests/helpers/tone.ts`, `.github/workflows/deploy.yml`, `.claude/skills/recorder-audio/SKILL.md`
- Modify: `.github/workflows/gate.yml`, `.gitignore` (add `node_modules`, `dist`, `test-results`, `playwright-report`)

**Interfaces:**
- Produces: `yin(buf: Float32Array, sampleRate: number, opts?: { threshold?: number; fmin?: number; fmax?: number }): { freq: number; clarity: number } | null` (defaults 0.12 / 400 / 2600). `rmsDb(buf: Float32Array): number`. `freqToWritten(freq: number): { midi: number; cents: number }` (rounds to the nearest semitone, then subtracts 12). `SILENCE_DB = -45`. Test helper `tone(freq: number, opts?: { sampleRate?: number; length?: number; harmonics?: number[]; noise?: number; amp?: number }): Float32Array`.
- `package.json` scripts: `dev`, `build` (`vite build`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `e2e` (`playwright test`, added in Task 12, until then `echo no e2e yet`), `gate` (`npm run typecheck && npm test && npm run build && npm run e2e`).

- [x] **Step 1: Write the failing tests**

`tests/audio/yin.test.ts`: for every sounding MIDI 72–98 (C5–D7), `yin(tone(f, { harmonics: [1, 0.3, 0.15], noise: 0.02 }), 48000)` returns a frequency within ±10 cents of `f`. `yin` on white noise at amplitude 0.1 returns `null`. `yin` on `new Float32Array(2048)` returns `null`.

`tests/audio/pitch.test.ts`: `freqToWritten(523.25)` → `{ midi: 60, cents: ≈0 }` (sounding C5 is written C4). `freqToWritten(1046.5).midi` → 72. `freqToWritten(880 * 2 ** (30 / 1200)).cents` is ≈ 30. `rmsDb(tone(440, { amp: 1 }))` ≈ −3.01 (±0.1). `rmsDb(new Float32Array(2048))` is `-Infinity` or below −200.

- [x] **Step 2: Run** `npx vitest run tests/audio` — Expected: FAIL, modules not found.

- [x] **Step 3: Implement `yin`, `rmsDb`, `freqToWritten`**

Port the spike algorithm (cumulative mean normalised difference, first dip under the threshold, then descend to the local minimum, parabolic interpolation). The spike lives at `/private/tmp/claude-501/-Users-jonasahnstedt-git-flute-hero/a0d708f1-8d66-445b-b603-c3a3a3a5de85/scratchpad/spike/index.html` if it still exists. The algorithm is also described in de Cheveigné & Kawahara (2002).

- [x] **Step 4: Run** `npx vitest run tests/audio` — Expected: PASS.

- [x] **Step 5: Build the pitch test page.** `pitch-test.html` + `src/pitch-test.ts` reproduce the spike page with the shared `yin`, `rmsDb` and `freqToWritten`: a Start button, the note name, cents, and the three stability readouts (detected while sounding %, note flips per second, median |cents|). Add it as a second Vite input in `vite.config.ts`. Check: `npm run build` exits 0, and `dist/pitch-test.html` exists.

- [x] **Step 6: CI.** In `gate.yml`, add `actions/setup-node@v4` (node 22, npm cache) and `npm ci`, then `npm run gate`, then the existing context-budget step. `deploy.yml` runs on push to `main`: `npm ci && npm run build`, `actions/upload-pages-artifact` with `dist`, and `actions/deploy-pages`, with `pages: write` and `id-token: write` permissions.

- [x] **Step 7: Knowledge capture.** Write `.claude/skills/recorder-audio/SKILL.md`. Its description is "Use when touching pitch detection, microphone settings, recorder octave or audio test fixtures". The body holds the facts: the YIN settings, the spike result of 95–100% on a Mac on 2026-11-30, approach C (CREPE) rejected for that reason (revisit if a device drops below 90%), soprano written = sounding − 12, the target device (Android Chrome, one phone per child), and the Task 5 statement that the sheet photos are not committed. Run `python3 scripts/check_context_budget.py`. Expected: exit 0.

- [x] **Step 8: Commit** `feat: scaffold, YIN pitch detection, pitch test page, CI and Pages deploy`.

- [x] **Step 9: MANUAL (parent) — hosting.** Make `jonaseck2/flute-hero` public, or confirm a paid GitHub plan. Then set GitHub → Settings → Pages → Source to "GitHub Actions". After the work merges to `main`, check that `https://jonaseck2.github.io/flute-hero/pitch-test.html` loads.

- [x] **Step 10: MANUAL (parent + child) — real-phone check.** On a child's Android phone in Chrome, open the pitch test page and play long G, A and B notes, a scale, and one song. Pass: "detected while sounding" ≥ 90%. Record the result and the phone model in `.claude/skills/recorder-audio/SKILL.md`. Below 90%, stop and reopen approach C with the user before Task 2.

---

### Task 2: Song types and note names

**Files:**
- Create: `src/song/types.ts`, `src/song/noteNames.ts`, `tests/song/noteNames.test.ts`

**Interfaces:**
- Produces, in `types.ts`:
  ```ts
  export type Note = { midi: number; beat: number; beats: number };
  export type TimeSig = [2 | 3 | 4 | 6, 4 | 8];
  export type Song = { id: string; title: string; bpm: number; notes: Note[]; timeSig: TimeSig;
    pickupBeats: number; keySig: number; source: 'recorded' | 'library'; libraryId?: string; createdAt: number };
  export type Mode = 'practice' | 'playalong';
  export type Result = { stars: 1 | 2 | 3; firstTry: number; total: number; streak: number };
  ```
  `keySig` counts sharps when positive and flats when negative.
- Produces, in `noteNames.ts`: `laneLabels(midis: number[], keySig: number): string[]` (input ascending, unique). A black key reads ♭ when `keySig < 0` and ♯ otherwise. When two lanes share a letter, the higher one gets a prime (`D′`). `hintName(midi: number, keySig: number): string` gives Swedish names: sharps `Ciss Diss Fiss Giss Aiss`, flats `Dess Ess Gess Ass B♭`, naturals `C D E F G A B`.

- [x] **Step 1: Failing tests:** `laneLabels([62,66,67,69,71,74], 1)` → `['D','F♯','G','A','B','D′']`. `laneLabels([65,70,72], -1)` → `['F','B♭','C']`. `hintName(66, 1)` → `'Fiss'`. `hintName(68, 0)` → `'Giss'`. `hintName(71, 0)` → `'B'`.
- [x] **Step 2: Run** `npx vitest run tests/song` — Expected: FAIL.
- [x] **Step 3: Implement.**
- [x] **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: song types and Swedish note names`.

---

### Task 3: NoteTracker

**Files:**
- Create: `src/audio/tracker.ts`, `tests/audio/tracker.test.ts`

**Interfaces:**
- Consumes: `SILENCE_DB` from `src/audio/pitch.ts`.
- Produces:
  ```ts
  export type Frame = { t: number; db: number; midi: number | null; cents: number };   // t in seconds
  export type TrackEvent = { type: 'onset'; t: number; midi: number } | { type: 'release'; t: number };
  export class NoteTracker {
    constructor(opts?: { holdMs?: number; dipDb?: number; dipWindowMs?: number; silenceDb?: number });
    push(f: Frame): TrackEvent[];
    current(): number | null;
  }
  ```
  Defaults: 80, 6, 150, −45. An onset's `t` is the time the stable run started. A release fires when no stable pitch has held for `holdMs`. A frame with `db < silenceDb`, or with `midi` outside 60–86, counts as no pitch.

- [x] **Step 1: Failing tests** (frames every 10 ms, built by a helper `run(spec)`):
  - `onset after 80 ms`: 100 ms of midi 67 → one onset with midi 67 and t = 0. 70 ms of midi 67 → no onset.
  - `single-frame flip ignored`: 300 ms of 67 with one frame of 69 in the middle → one onset only.
  - `tongued repeat`: 200 ms of 67 at −20 dB, then 40 ms at −28 dB, then 200 ms of 67 at −20 dB → two onsets on 67.
  - `slow fade is not a repeat`: 67 falling from −20 to −30 dB over 500 ms → one onset.
  - `silence releases`: 200 ms of 67, then 100 ms at −60 dB → onset, then release.
  - `out of range ignored`: 300 ms of midi 55, then 300 ms of midi 90 → no events.
- [x] **Step 2: Run** `npx vitest run tests/audio/tracker.test.ts` — Expected: FAIL.
- [x] **Step 3: Implement.** Track the running peak dB of the current note. Arm a dip when the level falls ≥ `dipDb` below the peak. If the level returns to within 3 dB of the peak within `dipWindowMs`, emit a new onset at the time of the rise and reset the peak.
- [x] **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: note tracker with hold filter and repeated-note onsets`.

---

### Task 4: Melody notation

**Files:**
- Create: `src/song/notation.ts`, `tests/song/notation.test.ts`

**Interfaces:**
- Produces: `parseMelody(src: string): Note[]`. Tokens are separated by whitespace or `|` (bar lines are ignored). A note token is `<letter>[#|b]<octave>:<beats>`, for example `G4:1`, `F#4:0.5`, `Bb4:1.5`. A triplet note is written `:1/3`. A rest is `r:<beats>`. Beats accumulate. Any other token throws `Error('bad token: <tok>')`.

- [x] **Step 1: Failing tests:** `parseMelody('G4:0.5 A4:0.5 | B4:1 r:1 C5:2')` → beats 0, 0.5, 1, 3 and midi 67, 69, 71, 72. `parseMelody('F#4:1/3 Bb4:1/3 C5:1/3')[2].beat` ≈ 2/3. `parseMelody('X4:1')` throws.
- [x] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: compact melody notation parser`.

---

### Task 5: Library data

**Files:**
- Create: `src/library/songs.ts`, `tests/library/songs.test.ts`

**Interfaces:**
- Consumes: `parseMelody`, `Song`.
- Produces: `export const LIBRARY: Song[]`. Each entry has `source: 'library'`, a stable `id` (a slug such as `jingle-bells`), `libraryId` equal to the `id`, and `createdAt: 0`.

**Sources.** The sheet photos are in `/Users/jonasahnstedt/.claude/uploads/a0d708f1-8d66-445b-b603-c3a3a3a5de85/` (`*-image.jpg`). The title is printed on each sheet. Transcribe the melody line (the top or Sopran part) of these songs, in the key on the sheet: Jingle Bells, Nu tändas tusen juleljus, Vår tupp är död (voice 1 only), Uti gröna lunden, Ulv räv och hare, Vinden går i träden, Nu grönskar det, Skye Boat Song, French Branle, 300-årig koral, Farandole, Trä på nålen, Det stod en jungfru, Den blomstertid nu kommer (the G major version), Evighetspolskan, Kling Klang, Fairy Dance, Långdans från Skåne (top Flute part), Vysjnij Volotjok (sheet title "Vysnij Volontjeck"). Play each repeat once. Where a photo is illegible, use the standard traditional melody in the sheet's key, and add a code comment `// from reference, sheet illegible`.

**Excluded.** Never transcribe the copyrighted sheets listed in the spec. The parent confirmed Långdans från Skåne and Vysjnij Volotjok as public domain on 2026-11-30.

**Extra songs.** Add 10 well-known Swedish public-domain children's songs and carols from memory, in a key inside C4–D6: Blinka lilla stjärna, Broder Jakob, Små grodorna, Gubben Noak, Bä bä vita lamm (Alice Tegnér, died 1943), Hej tomtegubbar, Staffan var en stalledräng, Nu är det jul igen, Imse vimse spindel, Prästens lilla kråka.

- [x] **Step 1: Failing tests:** `LIBRARY.length >= 29`. The ids are unique. Every note satisfies `60 <= midi <= 86`. Every `beat * 12` is an integer within 1e-9. `notes.length >= 8`. Beats increase strictly. No title matches `/Genom eld|blommorna|Blockflöjtsfest|Skye Dance|Premiärlåten|Johanna|Ettan|Svärdsdans|Mörker|Pavane|ABC|Emma/`.
- [x] **Step 2: Run** — Expected: FAIL. **Step 3: Transcribe.** **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: public-domain song library`.

---

### Task 6: Segmentation, tempo and quantiser

**Files:**
- Create: `src/record/segment.ts`, `src/record/quantize.ts`, `tests/record/segment.test.ts`, `tests/record/quantize.test.ts`

**Interfaces:**
- Consumes: `NoteTracker`, `Frame`, `Note`.
- Produces: `type RawNote = { midi: number; t: number; dur: number }` (seconds). `segment(frames: Frame[]): RawNote[]` runs a `NoteTracker`. A note ends at the next onset or release. Notes shorter than 0.08 s are dropped. `estimateBpm(raws: RawNote[], hint?: number): number` searches 50–160 (hint ±15% when given). It returns 100 for fewer than 2 notes. `quantize(raws: RawNote[], bpm: number): Note[]`: beat 0 is the first onset, every onset and length snaps to the per-beat best of a 1/4 or 1/3 grid, the minimum length is one grid unit, and the result lies on the 1/12 lattice.

- [x] **Step 1: Failing tests**
  - `segment`: frames for G-A-B (300 ms each, 20 ms silence between) → three RawNotes, durations 0.3 ± 0.03.
  - `quantize` round trip: for each of the four library songs `jingle-bells`, `var-tupp-ar-dod` (sixteenths), `tra-pa-nalen` (6/8) and one invented triplet melody, convert to RawNotes at 90 and at 120 bpm, add seeded random onset jitter of ±40 ms, then `quantize(raws, trueBpm)` → beats and lengths equal the original exactly.
  - `estimateBpm` with `hint = trueBpm` → within ±3%. Without a hint → within ±3% of `trueBpm`, `trueBpm * 2` or `trueBpm / 2`.
  - Edge (Review Focus 3): `segment([])` → `[]`. `estimateBpm([])` → 100. `quantize([], 100)` → `[]`. One note → `[{ beat: 0, ... }]`.
- [x] **Step 2: Run** — Expected: FAIL.
- [x] **Step 3: Implement.** Tempo cost per candidate bpm: Σ |onset − nearest grid point| in beats, plus 0.05 × (onsets off the eighth-note grid). Ties go to the bpm nearest 100.
- [x] **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: note segmentation, tempo estimate and quantiser`.

---

### Task 7: Matcher

**Files:**
- Create: `src/match/matcher.ts`, `tests/match/matcher.test.ts`

**Interfaces:**
- Consumes: `Note`, `Song`, `LIBRARY` (tests only).
- Produces: `type Match = { libraryId: string; score: number; transpose: number }`. `matchSong(notes: Note[], library: Song[]): Match | null` uses Smith-Waterman over interval sequences, with a duration-ratio bonus at a lower weight. The score is normalised to 0–1 by the query length. `transpose` is the median of `query.midi − library.midi` over aligned notes. `export const MATCH_THRESHOLD: number` is tuned so that the tests pass. `adoptLibrary(lib: Song, transpose: number): Song` returns a copy with a new `id`, `source: 'library'`, `libraryId`, and every midi shifted.

- [x] **Step 1: Failing tests** (iterate over every `LIBRARY` song):
  - Transposed by +2 and −3 → matches its own id with the right `transpose`.
  - The first 12 notes only, starting at note 4 → matches.
  - One wrong note in 16 → matches.
  - 50 seeded random melodies of 16 notes → `null`.
  - Fewer than 5 notes → `null`.
- [x] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: key-independent melody matcher`.

---

### Task 8: Share codec and storage

**Files:**
- Create: `src/share/codec.ts`, `src/storage/store.ts`, `tests/share/codec.test.ts`, `tests/storage/store.test.ts`

**Interfaces:**
- Produces, in `codec.ts`: `encodeSong(song: Song): string` (base64url, versioned binary: version byte, UTF-8 title, bpm, timeSig, pickup in twelfths, keySig, and per note: midi, start delta in twelfths, length in twelfths). `decodeSong(s: string): Song | null` never throws. It gives a new `id`, `source: 'recorded'` and `createdAt: Date.now()`.
- Produces, in `store.ts`:
  ```ts
  export type ProgressEntry = { best: Result; last: Result; plays: number };
  export interface Store {
    persistent: boolean;
    listSongs(): Song[];               // LIBRARY first, then saved songs, newest first
    saveSong(s: Song): void;
    deleteSong(id: string): void;
    getProgress(songId: string, mode: Mode): ProgressEntry | undefined;
    recordResult(songId: string, mode: Mode, r: Result): { improvedBy: number };  // max(0, r.firstTry − last.firstTry)
  }
  export function createStore(storage: Storage | null): Store;
  ```

- [x] **Step 1: Failing tests**
  - Round trip: every `LIBRARY` song, and one song titled `"Åsa's låt ♪"` with triplets and 6/8 → equal on title, bpm, timeSig, pickupBeats, keySig and notes.
  - Size: a 60-note song encodes to ≤ 300 characters.
  - Review Focus 2: `decodeSong('')`, `decodeSong('!!!')`, a valid string cut in half, and a string with version byte 99 → `null`.
  - Store with a `Map`-backed fake `Storage`: save, list, delete, and progress (best updates only when better, `improvedBy` is 0 on a worse result).
  - Review Focus 4: `createStore(null)` → `persistent === false`, and saving works in memory. A fake storage whose `setItem` throws `QuotaExceededError` → `saveSong` does not throw and `persistent` becomes `false`. Corrupt JSON in the key → an empty store, no throw.
- [x] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: share-link codec and local storage`.

---

### Task 9: Game engines, scoring and hints

**Files:**
- Create: `src/game/score.ts`, `src/game/feedback.ts`, `src/game/practice.ts`, `src/game/playalong.ts`, `tests/game/*.test.ts`

**Interfaces:**
- Consumes: `Song`, `Result`, `TrackEvent`.
- Produces:
  ```ts
  export function stars(firstTry: number, total: number): 1 | 2 | 3;
  export function hint(target: number, played: number): 'ok' | 'higher' | 'lower' | 'squeak';  // squeak: played − target === 12
  export type Judgement = { kind: 'hit' | 'wrong'; index: number; expected: number; played: number; firstTry: boolean };
  export class Practice {
    constructor(song: Song);
    readonly index: number; readonly done: boolean;
    onEvent(e: TrackEvent): Judgement | null;     // onsets only; a hit advances
    result(): Result;
  }
  export class PlayAlong {
    constructor(song: Song, tempoFactor: number);   // clamped to 0.5–1.2
    noteTime(i: number): number;                    // seconds from song start
    onEvent(e: TrackEvent, songTime: number): Judgement | null;   // ±0.25 s window
    tick(songTime: number): number[];               // indices that just passed unplayed
    done(songTime: number): boolean;
    result(): Result;
  }
  ```
  `streak` is the longest run of first-try hits.

- [x] **Step 1: Failing tests:** `stars(9,10)` → 3. `stars(7,10)` → 2. `stars(6,10)` → 1. `stars(0,10)` → 1. `hint(67,69)` → `'lower'`. `hint(67,79)` → `'squeak'`. Practice: a wrong onset followed by the right one advances with `firstTry: false`. A song of 10 played perfectly → 3 stars and streak 10. Two equal notes in a row need two onsets. PlayAlong at factor 0.5 doubles `noteTime`. An onset 0.3 s late does not hit. `tick` reports skipped notes once.
- [x] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** — Expected: PASS.
- [x] **Step 5: Commit** `feat: practice and play-along engines with scoring`.

---

### Task 10: Play screen and app shell

**Files:**
- Create: `src/main.ts`, `src/i18n/sv.ts`, `src/ui/router.ts`, `src/ui/songList.ts`, `src/ui/playScreen.ts`, `src/ui/lanes.ts` (canvas renderer), `src/ui/endScreen.ts`, `src/ui/wakeLock.ts`, `src/ui/style.css`, `src/audio/mic.ts`, `src/audio/synth.ts`, `tests/audio/mic.test.ts`
- Modify: `index.html`

**Interfaces:**
- Consumes: every earlier module.
- Produces: hash routes `#/` (song list), `#/play/<id>?mode=practice|playalong`, `#/record` (Task 11), and `#song=<data>` (Task 11). `openMic(): Promise<{ frames(cb: (f: Frame) => void): () => void; close(): void }>`, built on `requestAnimationFrame`, `AnalyserNode` fftSize 2048, `yin`, `rmsDb` and `freqToWritten`. `micErrorMessage(err: unknown): string` maps `NotAllowedError`, `NotFoundError` and other errors to Swedish strings from `sv.ts`. `playSong(song: Song, tempoFactor: number): { stop(): void; done: Promise<void> }`.
- Every element the e2e tests touch carries a `data-testid`: `song-<id>`, `mode-practice`, `mode-playalong`, `start`, `listen`, `stars` (text content `"1"`, `"2"` or `"3"`), `improved`, `record`, `mic-error`, `toast`.

- [x] **Step 1: Failing test:** `micErrorMessage(new DOMException('x', 'NotAllowedError'))` contains "mikrofon". `micErrorMessage(new Error('x'))` returns a non-empty string.
- [x] **Step 2: Run** — Expected: FAIL. **Step 3: Implement the shell and screens.** Behaviour comes from the spec's Play screen section. Lanes come from `laneLabels`. The played lane lights. A wrong note shows a soft marker in its lane (or an arrow at the edge lane when the note is outside the song's lanes) plus the `hint` text. A missed note fades to grey. The mode, tempo slider and Listen sit on the song screen. Start opens the microphone and requests the wake lock. The end screen shows stars, the streak, and `improved` only when `improvedBy > 0`. Use no red anywhere in `style.css`. When `store.persistent` is false, the song list shows the Swedish notice "Låtar sparas inte i den här webbläsaren".
- [x] **Step 4: Run** `npx vitest run` — Expected: PASS. Run `npm run dev` and open `http://localhost:5173/flute-hero/` in Chrome. Expected: the song list shows ≥ 29 songs, and a song opens with its lanes drawn. Screenshot at a 360×740 viewport, with no horizontal scroll.
- [x] **Step 5: Commit** `feat: song list, play screen and end screen`.

---

### Task 11: Record, recognise and share

**Files:**
- Create: `src/ui/recordScreen.ts`, `src/ui/shareImport.ts`
- Modify: `src/ui/router.ts`, `src/ui/songList.ts` (add Record and Share), `src/i18n/sv.ts`

**Interfaces:**
- Consumes: `openMic`, `segment`, `estimateBpm`, `quantize`, `matchSong`, `adoptLibrary`, `encodeSong`, `decodeSong`, `createStore`, `playSong`.
- Produces: `data-testid`s `rec-start`, `rec-stop`, `rec-countin` (checkbox), `rec-timesig` (select 2/4 3/4 4/4 6/8), `rec-empty`, `rec-title`, `rec-save`, `rec-again`, `match-prompt` (text holds the library title), `match-yes`, `match-no`, `share`, `import-save`.

- [x] **Step 1: Implement the record flow** from the spec's Recording section. Frames are collected between start and stop. The optional count-in is 4 clicks from `synth.ts`, and its bpm is the `estimateBpm` hint. Fewer than 2 notes shows `rec-empty` and no Save (Review Focus 3). A match above the threshold shows `match-prompt`. Yes saves `adoptLibrary(...)`. No keeps the recording.
- [x] **Step 2: Implement sharing.** Share copies `location.origin + base + '#song=' + encodeSong(song)` with `navigator.share` when present, and otherwise with the clipboard plus a toast. Opening `#song=` shows the decoded song with `import-save`. A `null` decode shows the toast "Länken fungerade inte" on the list (Review Focus 2).
- [x] **Step 3: Check** `npm run typecheck && npx vitest run` — Expected: exit 0.
- [x] **Step 4: Commit** `feat: record, recognise and share songs`.

---

### Task 12: End-to-end tests with a fake microphone

**Files:**
- Create: `playwright.config.ts`, `e2e/make-wav.ts`, `e2e/practice.spec.ts`, `e2e/record.spec.ts`, `e2e/share.spec.ts`
- Modify: `package.json` (`e2e`: `tsx e2e/make-wav.ts && playwright test`, devDeps `@playwright/test`, `tsx`), `.github/workflows/gate.yml` (add `npx playwright install --with-deps chromium` before `npm run gate`)

**Interfaces:**
- Consumes: `LIBRARY`, the routes and `data-testid`s from Tasks 10–11.
- `make-wav.ts` writes `test-results/fixtures/<id>.wav` (48 kHz mono 16-bit) for the library song with the fewest notes. It plays sounding pitch (written + 12) with harmonics [1, 0.3, 0.15] at the song's bpm, after 1.5 s of leading silence. Between equal consecutive notes it dips 25 ms to −10 dB, not to silence, which exercises the dip path. Between other notes it inserts 15 ms of silence. The config's `webServer` runs `vite preview`. The launch args are `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream` and `--use-file-for-fake-audio-capture=<wav>`.

- [x] **Step 1: Write the tests.**
  - `practice.spec`: open the song, choose `mode-practice`, press `start`, and wait for `stars` (timeout = WAV length + 10 s). Expect text `"3"`.
  - `record.spec`: open `#/record`, press `rec-start`, wait for the WAV length, press `rec-stop`. Expect `match-prompt` to contain the song's title.
  - `share.spec`: open `#song=` + the `encodeSong` output for a test song, press `import-save`, and expect the song in the list. Then open `#song=garbage` and expect `toast` to contain "Länken fungerade inte".
- [x] **Step 2: Run** `npm run e2e` — Expected: 3 passed. Stub check: change `stars` to always return 1, rerun, and confirm that `practice.spec` fails. Restore from a copy (`cp src/game/score.ts /tmp/score.bak` before the change, `cp` back after). Rerun and confirm the pass.
- [x] **Step 3: Run** `npm run gate` — Expected: exit 0, with the unit-test count and "3 passed" in the output.
- [x] **Step 4: Commit** `test: end-to-end practice, record and share with fake microphone`.

---

### Task 13: Delivery

**Files:**
- Modify: `README.md` (replace the template text: what the game is, how to play, `npm run dev`, `npm run gate`, the live URL, and a link to the template repo for the workflow), `CLAUDE.md` line 3 (describe this project), `docs/ROADMAP.md`

- [x] **Step 1: Update** `README.md`, `CLAUDE.md` line 3 and `docs/ROADMAP.md`. Check: `grep -c "Starter template" CLAUDE.md README.md` → 0 for both.
- [x] **Step 2: Run** `npm run gate && python3 scripts/check_context_budget.py` — Expected: both exit 0.
- [x] **Step 3: Commit** `docs: project README and roadmap`, then open the PR.
- [x] **Step 4: MANUAL (parent + child).** After the merge, the deploy workflow is green. On a child's Android phone, open `https://jonaseck2.github.io/flute-hero/`, play one library song in Practice to the end screen, record one song, and share it to the other phone. Note any detection problem in `.claude/skills/recorder-audio/SKILL.md`.
- [x] **Step 5: MANUAL (parent), when available.** Record each child playing 2–3 songs on the phone (WAV or M4A) and give the files to Claude. A follow-up plan adds them as fixtures to tune `NoteTracker` and `MATCH_THRESHOLD`.


## Close-out (2026-12-01)

Merged to `main` and live at https://jonaseck2.github.io/flute-hero/. Boxes ticked at close-out:
progress was tracked in the session's SDD ledgers, not in this file.

Evidence, `npm run gate` on branch `feat/grenadiers-fingering` (main plus this change), exit 0:

```
 Test Files  77 passed (77)
      Tests  1171 passed | 2 skipped (1173)
  63 passed (2.9m)
```

Open human checks (real recorders, phones, the kids' judgement) are in the tracker's Follow-ups
sheet, not here.

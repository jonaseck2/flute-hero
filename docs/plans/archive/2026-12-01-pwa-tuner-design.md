# PWA and Tuner — Design

Both features run after `feat/drills-tone` merges. Both register in `src/features.ts`.

## 1. Installable offline PWA

**Decisions (my call, 2026-12-01, revisit):**

- **Manifest.** `public/manifest.webmanifest`: name "Flute Hero", short_name "Flute Hero", `display: standalone`, `theme_color` and `background_color` `#12163a` (the `theme-color` meta in `index.html`), `start_url` and `scope` both `./`. Relative values keep it valid under `/flute-hero/` on GitHub Pages.
- **Icons.** One hand-made `public/icons/icon.svg`. `scripts/make-icons.ts` renders it with Playwright to 192 and 512 px PNG, plus a 512 px maskable PNG. The PNGs are committed.
- **Fonts.** The app uses one Google font, Bricolage Grotesque (the brief said two). It is OFL-licensed, so self-hosting is allowed. The variable woff2 (latin subset) goes in `src/ui/fonts/` with its `OFL.txt`, loaded by `@font-face` in `style.css`. Vite hashes it into the bundle. The Google Fonts links leave `index.html`. Rejected: system fonts offline, because the look would change between sessions.
- **Service worker.** Hand-written, no dependency. A small Vite plugin in `build/swPlugin.ts` runs in `closeBundle`, lists every file in `dist` (minus `sw.js` and the two test pages) and writes `dist/sw.js` from `src/sw.template.js`. The cache name is `flute-hero-<hash>`, the hash taken from the file list and contents.
- **Strategy.** Cache-first for everything precached. Navigations fall back to the cached `index.html`. No network-first route exists, because the app has no server data. Old caches are deleted on `activate`.
- **Update.** The new worker waits. A toast "Update available" with a Reload button shows when it is waiting. Reload posts `SKIP_WAITING`, then reloads on `controllerchange`. Nothing reloads by itself.
- **Install hint.** Feature id `install`, default on. Settings shows an "Install app" button after `beforeinstallprompt` fires on Android Chrome. The button is absent when the prompt never fires or the app is already standalone.
- **Unchanged.** The mic works offline. `localStorage` data is untouched. The worker registers only in production builds.

## 2. Tuner

**Decisions (my call, 2026-12-01, revisit):**

- **Route.** `#/tuner`, linked from the song list (`data-testid="tuner-link"`). Feature id `tuner`, default on. Off means no link and the route shows the song list.
- **Screen.** Large note name, a cents needle, a Hz readout, a "hold steady" meter and a reference-tone button.
- **Note name.** Written pitch for the chosen instrument. `settings.instrument` is used when the instruments plan has landed, otherwise soprano.
- **Needle.** Green band ±10 cents. Grey outside the band. Never red (see design-decisions, "Never shaming").
- **Hold steady.** Standard deviation of cents over the last 1 s on one note. The meter is full at σ ≤ 12 cents, the cut-off in `toneConfig.ts`.
- **Reference tone.** A button plays the shown note for 2 s through the speaker. Arrows step the note by a semitone. The mic frame subscription is dropped while the tone plays, plus 150 ms, so the speaker is not measured.
- **Pure model.** `src/game/tunerModel.ts` takes `analyseFrame` output and returns `{ midi, cents, hz, wobble, steady }`. It takes the median of the last 8 voiced frames and changes note only after 3 frames agree, with a 10-cent hysteresis at the half-semitone edge. `hz` is the sounding frequency, computed from the written note and the instrument offset.

## Closed loop

- **Tuner model.** The virtual player renders a held note at offsets −40, −20, 0, +20 and +40 cents on five notes. `runOffline` feeds `tunerModel`. The reported cents must sit within ±2 of the offset and the name must match. If the measured gap is larger, the plan records the number and stops. The ±2 target is not widened silently.
- **Tuner e2e.** The fake-mic WAV plays the fixture song. The test expects `tuner-note` to show the first note's name.
- **PWA e2e.** The manifest is served and valid, every icon URL returns 200, the service worker registers and controls the page, then `context.setOffline(true)` and a reload still render the song list.
- **Plugin unit test.** `renderSw` is pure. The cache name changes with one file hash and is otherwise stable.

## Out of scope

Push notifications, background sync, a strobe tuner view.

## Human checks (not synthesisable)

Install on a real Android phone. Open it in flight mode. Tune a real recorder. These go in the follow-up tracker as "With the kids".

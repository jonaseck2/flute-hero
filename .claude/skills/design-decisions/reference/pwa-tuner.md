## PWA and tuner (2026-12-02)

- **Self-hosted font.** `src/ui/fonts/bricolage-grotesque-latin.woff2`, in the worker's precache. Why: a font fetched from Google cannot load offline, and its stalled request held `page.goto` to the test timeout (see project-ops).
- **Rejected: system-font fallback.** The heading font is part of the look, and a swap between online and offline would show as a different app. The woff2 is one file, so keeping the real font costs less than the fallback.
- **Rejected: auto-reload on a new version.** The first install fires `controllerchange` (`clients.claim`), and a reload there emptied a half-typed song (goals.spec). Even for updates, a child mid-song would lose the run. The toast offers Reload, and `SKIP_WAITING` plus one reload happens only after the tap.
- **Tuner shows written pitch, sounding Hz.** `hz` includes `writtenOffset`, so the same fingering shows the same note name on every recorder.

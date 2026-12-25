# Piano as an instrument: design

**Why.** Many Swedish homes have an old, untuned, unused acoustic piano. The app can make it playable for a child: one-hand melodies, the same songs, no shaming.

**Decided by the parent (2026-12-25).** Same app. Piano is a choice beside soprano, alto and tenor. One finger at a time. Microphone only. An octave off is the player's hand and must never be absorbed as tuning.

**Approaches.** (1) A fork: every fix twice, rejected. (2) Same app, piano as an `Instrument` (chosen). (3) MIDI input: exact, needs a digital piano, later.

**How it works.**
- `tune`: the player presses C4, E4, G4, C5. The median offset (cents) is stored as `pianoCents`. It becomes a fractional `writtenOffset`, so detection and Listen both follow the piano.
- `strike`: a new pitch counts as today. The same pitch again counts only with a hammer strike near it. Numbers: `.claude/skills/recorder-audio/reference/piano.md`.
- `keyboard`: replaces the fingering chart. It sits under the lanes, the next key lit.
- Recorder-only features are off while piano is chosen: tone, tuner, Path, drills, Play together, Second part, Concert, Fife & drum.
- A piano run writes no per-note stats and no skill evidence, because those describe recorder playing. Stars, scores and practice time are shared.
- Feature switch `piano`, default on.

**Out.** Chords, two hands, pedal, a piano skill path, separate stars per instrument.

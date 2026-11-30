# Closed-loop verification

Loaded every session. Directive from the parent, 2026-11-30.

- **Every feature closes its own loop without a human.** The test plays the input (a synthesised
  performance: the virtual player, a fake-mic WAV) *and* measures the output, end to end, through the
  same code path the app uses.
- **Measure the gap, don't assume it.** When a plan says "the detector will catch X", render X with the
  virtual player, run it, and record detected vs expected. A claim without that number is untested.
- **Human checks are for what synthesis cannot reach**: real recorders, real phone microphones, a child's
  judgement. List them in the follow-up tracker, and name the closed-loop test that covers everything else.
- **Every feature can be switched off** through the feature registry (`src/features.ts`), so a rough
  feature never blocks the rest.

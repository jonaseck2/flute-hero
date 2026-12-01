# Record mode: tempo estimate (2026-12-01)

**Trigger.** The parent played one take into two phones at once. The Mac read 155 bpm and the
Android read 90 bpm. Pitch agreed on 80 of 82 notes, and both takes lasted 28.2 s. The app's own
playback recorded into a phone came out exact: synthetic timing has one tempo that fits, a
person's timing does not.

**Cause.** The old `estimateBpm` searched 50-160 bpm for the grid that fits positions measured
from the first onset. A person's tempo drifts a few per cent. Over a take that drift adds up
to a fraction of a beat, many tempos fit about equally badly, and small timing differences
decide between unrelated tempos.

**Fix in `src/record/quantize.ts`.**
1. `roughBpm` scores each note-to-note gap against plain notation (halves, quarters, eighths
   free; sixteenths cost 0.25, triplets 0.4; tolerance 0.2 beat) plus a prior toward 100 bpm
   (0.1 per octave). Gaps do not accumulate drift.
2. `fitBpm`, the old grid fit, refines only within rough ±2 %. A wider window brings back
   the drift sensitivity. Measured over refine windows of 2, 4, 6 and 10 %: agreement 410, 382,
   368 and 339 of 444.
3. With a count-in hint, only the grid fit runs (hint ±15 %), as before.

**Measured** (`tests/record/humanise.ts`: drift 6 % over 12 s, jitter ±30 ms, short notes
rushed 20 ms. 37 library songs × 80/110 bpm × 4 seeds):

| | tempo right (±8 %, ×2, ÷2) | take pairs within 8 % |
|---|---|---|
| old | 279/296 | 271/444 |
| new | 294/296 | 410/444 |

Through the audio path (`tests/loop/recordTempo.loop.test.ts`, drift 5 %, two takes per song),
the old estimator fails 4 of 5 songs on "two takes within 5 %". The new one passes 5 of 5.

**Rejected: gap-only scoring without the grid-fit refine.** It is less precise. 5 of 30
existing unit tests failed, for example 93.5 bpm on a 90 bpm take.

**Rejected: following the player's tempo while placing notes (dewarp).** Three variants were
tried: an adaptive beat, a windowed median beat, and placing each note from its snapped
neighbours. All three accumulate their own noise. After one long note, one slip shifted every
later note by a quarter beat. No variant beat the fixed-tempo placement.

**Open gap.** Note lengths under drift. At the true tempo, 99.3 % of lengths are right without
drift and 79.2 % with 6 % drift, and no take is perfect. Recorded songs need the editor for
lengths. The roadmap lists this.

**Not verifiable from share links.** Stored notes are snapped to each phone's grid, so
re-estimating from them returns the stored tempo. Repeat the two-phone take to check on
real data.

# Play along follows the player (2026-12-01)

`src/game/songClock.ts` + `src/game/followConfig.ts`. The clock maps wall time to song time at the run's
nominal factor; PlayAlong, lanes and staff read it. Per onset: songTime → PlayAlong.onEvent (judge) →
clock.onOnset (pull). A match is an onset whose pitch equals one of the next 4 expected notes within
[−3, +1] beats; it re-anchors with PHASE_GAIN 0.7 and steps the rate by RATE_GAIN 0.35 × error / interval,
capped ±8 % per note, factor 0.5–1.5.

Closed loop (`tests/loop/follow.loop.test.ts`, 40 notes, start 0.7, jitter 25 ms): jingle-bells,
oh-susanna, skye-boat-song at 0.55, 1.3, 1.45 and 1.0 with 5 % drift → 3 stars, 0 wrong, mean rate error
≤ 0.9 %, worst ≤ 7.9 %. Guard, Follow off at 1.3: 1 star. Steadiness (Medium): ±15 ms jitter 100 %
Perfect, ±120 ms 57 %. A constant lag is absorbed (Follow on grades timing as steadiness).

e2e (`e2e/follow.spec.ts`): fake mic at 100 %, Easy start 70 % → data-tempo ≥ 90 within the run, ≥ 2 stars.
With the old window (1.5 beats, next 2 notes) the clock stuck at 64 %: the player ran > 1.5 beats ahead.

Latency: PlayAlong gets wall-shifted song time with latencyMs 0; latency is learned only from runs with
Follow off. A followed run records its average tempo (mastery still needs tempo ≥ the level's).
Not testable here: real children's tempo changes; listed in the tracker.

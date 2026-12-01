# Play along at the player's speed

**Goal.** In Play along the song follows the player's tempo. A child who knows a song can play it faster than Hard's 100 %, and a child who meets a new song can play it slower than Easy's 70 %. The lanes, the staff and the grades move with them. This is the parent's report from the kids' first session (2026-12-01): Practice was the favourite because it waits for them. In Play along, songs they knew felt too slow even on Hard, and new songs too fast on Easy.

**Scope.**
- In: a song clock with a variable rate that follows the player's onsets in Play along. A start tempo that remembers the player's last speed on this song. The tempo slider and the `PlayAlong` clamp widened to 50–150 %. A "Follow me" switch in "More" (default on). Feature id `followTempo`. A closed-loop test.
- Out:
  - Practice is unchanged; it already waits.
  - Drills keep their fixed tempo steps.
  - With drums or the march click on, the tempo stays fixed, because both are scheduled ahead in time.
  - Concert, Record and Listen are unchanged.
  - Leaderboard rows keep one row per run, and the row shows the run's average tempo.

**Verification.**
- `npm run gate` exits 0 (typecheck, unit, build, e2e at 4 workers). CI runs the same command plus `python3 scripts/check_context_budget.py`.
- Closed loop: `npx vitest run tests/loop/follow.loop.test.ts`. The virtual player plays 3 library songs through the real `RunToneLog`/`PlayAlong` path, with the clock in the loop, at tempo factors 0.55, 1.3 and 1.45, starting from the Easy tempo (0.7). It also plays 1.0 with 5 % drift over 12 s. Each case asserts the following, and the test prints the numbers per case:
  - the clock rate is within 5 % of the player's rate after the first 8 notes;
  - ≥ 2 stars;
  - 0 correct notes graded Wrong.
- Same test, guard: with `followTempo` off, the 1.3 case falls below 2 stars. This proves the test reaches the follower.
- e2e `e2e/follow.spec.ts`: the fake microphone plays the fixture at 100 %. Easy Play along starts at 70 % and reaches ≥ 2 stars with Follow on. `data-tempo` on the stage reads ≥ 90 at the end.
- Red check: each new test fails with the follower stubbed out (copy-restore).

## Rulings

- **The clock warps time, `PlayAlong` is unchanged.** `SongClock.songTime(t)` returns the time the song would have reached at the run's nominal factor. `PlayAlong`, the lanes and the staff consume it as they consume wall time today. **Why:** one change point, no new grading path. **Cost if wrong:** grading windows are fixed in song seconds and stretch with the rate. At 150 % a 250 ms window is 167 ms of real time.
- **Follow rule:** after each judged note (`hit` or `close`), the rate moves toward the player's rate. Error = onset − expected, in beats. New rate = rate × (1 − 0.35 × error / beats since the last note). The step is capped at ±8 % per note and the rate at 0.5–1.5 × song bpm. Wrong notes and misses do not move it. **Why:** a jittered onset must not jerk the lanes, and a run of fast notes must still catch up within about 8 notes. **Cost if wrong:** tune the constants in `followConfig.ts` against the loop table.
- **Start tempo:** the last Play along average tempo on this song and level if there is one, else the level's tempo. Kept per song in the store (`pace` slice). **Why:** a known song starts where the child left it. **Cost if wrong:** one tap on the slider.
- **Drums and march click force Follow off** and show "Follow me is off while drums play" in "More". **Why:** both are scheduled ahead at a fixed tempo. **Cost if wrong:** a later plan reschedules them.

## Tasks

- [x] **Task 1: `SongClock` and the follow rule.** `src/game/songClock.ts`: `class SongClock { constructor(nominalFactor: number, startFactor: number, follow: boolean); songTime(t: number): number; beats(t: number): number; onJudged(expectedSongTime: number, playedSongTime: number, beatsSinceLast: number): void; rate(): number }`. Constants go in `src/game/followConfig.ts`. Unit tests check: a constant early player raises the rate; a jittered on-tempo player keeps the rate within ±3 %; the step and rate caps hold; wrong notes and misses never move the rate.
- [x] **Task 2: closed loop.** `tests/loop/follow.loop.test.ts` as in Verification. `playOffline` gains an optional clock, so the harness and the screen use the same `SongClock`. Tune `followConfig.ts` against the printed table, and record the values tried in a comment.
- [x] **Task 3: the screen.** `playScreen.ts`: Play along reads song time and `ds.pos` from the clock. The tempo slider and the `PlayAlong` clamp go to 50–150. "Follow me" goes in "More", and the stage carries `data-tempo` (the current rate in %). Add the `followTempo` feature (default on), the `pace` store slice (additive, a malformed value loads as empty), and en.ts strings. Drums and march click force Follow off.
- [x] **Task 5: key picker (parent, 2026-12-01).** In "More", the key control becomes a list of the playable keys (`playableKeys(storedSong, inst)`), one button per key. The selected key is the shift you get. Each button reads its key name and three facts computed from the fitted song: the range (lowest–highest written note, e.g. "F♯4–C6"), how many notes need the thumb half-hole (count notes whose `fingeringFor(midi, inst).thumb` is the half state), and the top note. Example: "G major · F♯4–C6 · 60 half-thumb notes". "Best key" stays as a tag on the best entry, not a separate button. The list replaces Lower/Higher. A change keeps "More" open (already on main). Unit test: the facts for Anthem-like input (a song spanning B3–F5 in C) in G = F♯4–C6, and in D = C♯4–G5, with half-thumb counts that match the fingering table. e2e: tapping a key entry sets `transpose-out` and keeps "More" open; the list fits 360 px.
- [x] **Task 4: e2e, docs and close-out.** `e2e/follow.spec.ts`. In the `design-decisions` skill, the rulings above. In the `recorder-audio` skill, the loop table. Tracker: a human check that the kids play a known song faster than Hard and a new song slower than Easy. `npm run gate`, then run `close-out` in the same session as the merge (project-ops).


## Close-out (2026-12-01)

All tasks done. `E2E_PORT=4176 npm run gate` on `feat/play-along-follow` (main merged in), exit 0:

```
 Test Files  81 passed (81)
      Tests  1202 passed | 2 skipped (1204)
  64 passed (2.9m)
```

Closed loop and e2e numbers: `.claude/skills/recorder-audio/reference/follow-tempo.md`. Human check
(kids play a known song faster than Hard and a new one slower than Easy) is in the tracker.

# Roadmap

Active work. Each line links a plan in [`plans/`](plans/). Add a plan under **Now** / **Next**
when you start it; `close-out` moves it to the [shipped log](plans/archive/ROADMAP.md) when it's
done.

## Now

_Actively building. Link the active plan._

- Nothing in progress. Shipped plans are in the log below.

## Next

_Decided, not started. A spec may exist; the plan doesn't yet._

- Play along at the player's speed. Kids' first session (2026-12-01): Practice was the favourite because it waits for them. In Play along, songs they know felt too slow even on Hard, and new songs too fast on Easy. No plan yet.
- [Installable app and tuner](plans/2026-12-01-pwa-tuner.md) — offline PWA, update toast, tuner screen. Spec [here](plans/2026-12-01-pwa-tuner-design.md).
- Poly-test takes (tooling live at /flute-hero/poly-test.html; runbook docs/runbooks/poly-test.md).
- [Play together](plans/2026-12-01-play-together.md) — one phone, many players: Take turns, Team, Duet parts (after a synthetic spike). Spec [here](plans/2026-12-01-multiplayer-design.md). Plan written, not started.
- Second harmony — the app plays the melody, you play the second voice; ear ladder H1–H4. Spec [here](plans/2026-12-01-second-harmony-design.md), part of Play together. No plan yet; a synthetic speaker-gap test comes first.

## Later

_Ideas worth keeping, not yet committed to._

- Recording: note lengths under tempo drift. 79 % right at 6 % drift (99 % without drift). Three ways of following the tempo were tried and rejected; see `.claude/skills/recorder-audio/reference/record-tempo.md`.
- Easy version, second attempt: the first fold rule (by note length) was parked 2026-12-01 because the folded British Grenadiers dropped main notes. A new rule must keep the tune recognisable, proven by a closed-loop `matchSong` test. Details in `.claude/skills/design-decisions/SKILL.md`.
- Band chimes in and duets on one phone: score-informed detection, decided by the poly-test results (2026-11-30).

---

Shipped → [`plans/archive/ROADMAP.md`](plans/archive/ROADMAP.md)

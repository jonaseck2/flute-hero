# Roadmap

Active work. Each line links a plan in [`plans/`](plans/). Add a plan under **Now** / **Next**
when you start it; `close-out` moves it to the [shipped log](plans/archive/ROADMAP.md) when it's
done.

## Now

_Actively building. Link the active plan._

- [Sheet scan, second spike](plans/2026-12-01-sheet-scan-detector.md) — detector pipeline after Liu et al. 2023, trained on the RTX 4070 machine in a separate session. Bar: 90 % pitch on the clear family photos. Spec [here](plans/2026-12-01-sheet-scan-detector-design.md), survey in docs/research/2026-12-01-sheet-scan-survey.md.

## Next

_Decided, not started. A spec may exist; the plan doesn't yet._

- [Play along at the player's speed](plans/2026-12-01-play-along-follow.md) — the song follows the child's tempo, 50–150 %. From the kids' first session (2026-12-01). Next to build.
- [Installable app and tuner](plans/2026-12-01-pwa-tuner.md) — offline PWA, update toast, tuner screen. Spec [here](plans/2026-12-01-pwa-tuner-design.md).
- Poly-test takes (tooling live at /flute-hero/poly-test.html; runbook docs/runbooks/poly-test.md).
- [Play together and second harmony](plans/2026-12-01-play-together.md) — one phone, many players (Take turns, Team, Duet after a synthetic spike), and second harmony: the app plays the melody, you play the second voice, ear ladder H1–H4. Specs: [multiplayer](plans/2026-12-01-multiplayer-design.md), [second harmony](plans/2026-12-01-second-harmony-design.md). After Play along at the player's speed.

## Later

_Ideas worth keeping, not yet committed to._

- Recording: note lengths under tempo drift. 79 % right at 6 % drift (99 % without drift). Three ways of following the tempo were tried and rejected; see `.claude/skills/recorder-audio/reference/record-tempo.md`.
- Easy version, second attempt: the first fold rule (by note length) was parked 2026-12-01 because the folded British Grenadiers dropped main notes. A new rule must keep the tune recognisable, proven by a closed-loop `matchSong` test. Details in `.claude/skills/design-decisions/SKILL.md`.
- Band chimes in and duets on one phone: score-informed detection, decided by the poly-test results (2026-11-30).

---

Shipped → [`plans/archive/ROADMAP.md`](plans/archive/ROADMAP.md)

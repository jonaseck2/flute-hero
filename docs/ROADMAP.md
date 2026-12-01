# Roadmap

Active work. Each line links a plan in [`plans/`](plans/). Add a plan under **Now** / **Next**
when you start it; `close-out` moves it to the [shipped log](plans/archive/ROADMAP.md) when it's
done.

## Now

_Actively building. Link the active plan._

- [Flute Hero v1](plans/2026-11-30-flute-hero.md) — recorder practice game, spec [here](plans/2026-11-30-flute-hero-design.md). Live; awaiting the kids' phone test before close-out.
- [Learning levels](plans/2026-11-30-learning-levels.md) — Easy/Medium/Hard ladder, positive grades, personal leaderboard, staff, baroque fingering legend, weekly goal, English UI. Spec [here](plans/2026-11-30-learning-levels-design.md). Merged and live; awaiting the kids' phone test before close-out.
- [Drills and tone](plans/2026-12-01-drills-and-tone.md) — feature toggles, virtual player + closed-loop harness, tone rings, targeted drills. Spec [here](plans/2026-12-01-drills-and-tone-design.md). Merged and live 2026-12-01; awaiting the kids' real-recorder check.
- [Instruments: tenor and alto](plans/2026-12-01-instruments.md) — spec [here](plans/2026-12-01-instruments-design.md). Merged and live 2026-12-01; awaiting the kids' real alto and tenor check before close-out.
- [Your goals](plans/2026-12-01-goals.md) — song entry and MIDI/MusicXML import, goal songs, phrases, transpose, march drills, concert mode, Colonization marches. Spec [here](plans/2026-12-01-goals-design.md). Merged and live 2026-12-01; awaiting the parent's phone checks (enter and pin a song, `.mxl` import, concert share) and the kids' march-click try.
- [Fife & drum](plans/2026-12-01-fife-drum.md) — optional field drums that build with the combo; masked detection, closed-loop gap test. Spec [here](plans/2026-12-01-fife-drum-design.md). Merged and live 2026-12-01; awaiting the kids' phone test (drum-to-recorder ratio at the mic, extra or missed notes).
- [Path & Explorer progression](plans/2026-12-01-progression.md) — skill map, guided stations, placement check, challenge cards, ear mode. Spec [here](plans/2026-12-01-progression-design.md). Merged and live 2026-12-01; awaiting the kids' first Path launch and the parent's placement check and Ear item.

## Next

_Decided, not started. A spec may exist; the plan doesn't yet._

- [The British Grenadiers (song) and a large fingering chart](plans/2026-12-01-grenadiers-song-big-fingering.md) — the kids' song version beside the fife version; the next note's fingering drawn large and dimmed on the right of the lanes.


- [Installable app and tuner](plans/2026-12-01-pwa-tuner.md) — offline PWA, update toast, tuner screen. Spec [here](plans/2026-12-01-pwa-tuner-design.md).
- Poly-test takes (tooling live at /flute-hero/poly-test.html; runbook docs/runbooks/poly-test.md).

- [Play together](plans/2026-12-01-play-together.md) — one phone, many players: Take turns, Team, Duet parts (after a synthetic spike). Spec [here](plans/2026-12-01-multiplayer-design.md). After progression.

## Later

_Ideas worth keeping, not yet committed to._

- Recording: note lengths under tempo drift. 79 % right at 6 % drift (99 % without drift). Three ways of following the tempo were tried and rejected; see `.claude/skills/recorder-audio/reference/record-tempo.md`.
- Easy version, second attempt: the first fold rule (by note length) was parked 2026-12-01 because the folded British Grenadiers dropped main notes. A new rule must keep the tune recognisable, proven by a closed-loop `matchSong` test. Details in `.claude/skills/design-decisions/SKILL.md`.
- Band chimes in and duets on one phone: score-informed detection, decided by the poly-test results (2026-11-30).

---

Shipped → [`plans/archive/ROADMAP.md`](plans/archive/ROADMAP.md)

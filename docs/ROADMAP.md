# Roadmap

Active work. Each line links a plan in [`plans/`](plans/). Add a plan under **Now** / **Next**
when you start it; `close-out` moves it to the [shipped log](plans/archive/ROADMAP.md) when it's
done.

## Now

_Actively building. Link the active plan._


## Next

_Decided, not started. A spec may exist; the plan doesn't yet._

- Sheet scanner in the app — spike 2 passed (97 % pitch on 5 frozen photos, report docs/research/2026-12-01-sheet-scan-spike-2.md). Plan to write: camera screen, correction editor, feature flag, on the sequence arm (branch `spike/sheet-scan-2`). Models: GitHub release `sheet-scan-models-2026-12-02` (CRNN ships as is, citing CPMS). First tasks: extra staves (~120 extra notes on 185), scale augmentation.
- [Installable app and tuner](plans/2026-12-01-pwa-tuner.md) — offline PWA, update toast, tuner screen. Spec [here](plans/2026-12-01-pwa-tuner-design.md).
- Poly-test takes (tooling live at /flute-hero/poly-test.html; runbook docs/runbooks/poly-test.md).

## Later

_Ideas worth keeping, not yet committed to._

- Recording: note lengths under tempo drift. 79 % right at 6 % drift (99 % without drift). Three ways of following the tempo were tried and rejected; see `.claude/skills/recorder-audio/reference/record-tempo.md`.
- Easy version, second attempt: the first fold rule (by note length) was parked 2026-12-01 because the folded British Grenadiers dropped main notes. A new rule must keep the tune recognisable, proven by a closed-loop `matchSong` test. Details in `.claude/skills/design-decisions/SKILL.md`.
- Band chimes in and duets on one phone: score-informed detection, decided by the poly-test results (2026-11-30).

---

Shipped → [`plans/archive/ROADMAP.md`](plans/archive/ROADMAP.md)

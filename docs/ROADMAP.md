# Roadmap

Active work. Each line links a plan in [`plans/`](plans/). Add a plan under **Now** / **Next**
when you start it; `close-out` moves it to the [shipped log](plans/archive/ROADMAP.md) when it's
done.

## Now

_Actively building. Link the active plan._

- [Sheet scanner in the app](plans/2026-12-02-sheet-scanner-app.md) — photo → notes on the phone, sequence arm, staff toggles, existing editor. Spec [here](plans/2026-12-02-sheet-scanner-app-design.md). Models: release `sheet-scan-models-2026-12-02`. After it: extra staves (~120 extra notes on 185), scale augmentation.

- [Easy version, second attempt](plans/2026-12-02-easy-version-2.md) — fold only ornaments, gate every song on a recognisability score, "Name that tune" page for family data. Spec [here](plans/2026-12-02-easy-version-2-design.md).

## Next

_Decided, not started. A spec may exist; the plan doesn't yet._

- Poly-test takes (tooling live at /flute-hero/poly-test.html; runbook docs/runbooks/poly-test.md).

## Later

_Ideas worth keeping, not yet committed to._

- Recording: note lengths under tempo drift. 79 % right at 6 % drift (99 % without drift). Three ways of following the tempo were tried and rejected; see `.claude/skills/recorder-audio/reference/record-tempo.md`.
- Band chimes in and duets on one phone: score-informed detection, decided by the poly-test results (2026-11-30).

---

Shipped → [`plans/archive/ROADMAP.md`](plans/archive/ROADMAP.md)

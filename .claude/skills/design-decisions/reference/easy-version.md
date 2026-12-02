# Easy version: the parked fold rule

Moved from SKILL.md on 2026-12-02 to keep the body under the compaction window. The parking itself stays in SKILL.md.

- **Easy folds very short notes (parent, 2026-12-01).** Replaces "Rejected: optional notes on Easy" (2026-11-30, "Easy is slower, not thinner"): a song with much flair, such as The British Grenadiers, was out of reach of the kids. Medium and Hard still require every note. Rule in `src/game/easyVersion.ts`: a note folds when it lasts under 0.25 s at Easy tempo and is not on a main beat (2/4 both beats, 3/4 beat 1, 4/4 beats 1 and 3, 6/8 the two dotted-quarter pulses). Its length goes to the note before it (to the note after it at the very start). At most 1 in 3 notes of a bar fold, shortest and weakest first. Toggle: `easyVersion`. Chip "Easy version" shows when something folded.

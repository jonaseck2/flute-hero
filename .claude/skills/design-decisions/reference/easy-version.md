# Easy version (first rule 2026-12-01, second rule 2026-12-02, see above)

- **The fold is built on the played song** (after key shift and instrument fit), in Practice and Play along, and only on Easy. Why: folding is by duration and beat, which a shift does not change, and the lanes, staff, legend and detector must all see the same notes. Switching level rebuilds the screen. A drill is never folded.
- **The threshold uses `LEVELS.easy.tempo` (0.7), not the tempo slider.** Why: the notes must not change when a child nudges the tempo. Cost: at a faster slider setting some notes under 0.25 s at that speed stay.
- **No tie merge.** The song model has no ties, so equal neighbouring pitches always stay separate notes. A fold only lengthens the note before it. A fold across a rest does not lengthen it, so a rest is never filled.
- **An Easy run with folded notes writes no per-note stats.** Why: `addRunStats` is keyed by note index of the stored song, and fewer notes would misalign it. Mapping kept notes back to their indices costs a new field for a gain that Medium and Hard runs already supply. Cost: Easy runs on a folded song add no weakness evidence. Result, stars, mastery and leaderboard are stored as for any Easy run.
- **Folded notes are never shown and never count as missed.** The Easy song simply has fewer notes. Measured (second rule): The British Grenadiers folds 18 of 158 (equal-pitch pairs are not created) (see `tests/loop/easyVersion.loop.test.ts`, which prints the count for every library song and plays the Easy version to 3 stars).

## Second rule: numbers and options (2026-12-02)

- Measured: British Grenadiers 18 of 158 folded, self 0.691; 8 songs fold, the other 29 are unchanged. The `parked` mechanism in `src/features.ts` was removed with it (no other user). **Human data:** `name-that-tune.html` + `npm run tune:report` (runbook `docs/runbooks/name-that-tune.md`) set the real threshold. **Rejected for now:** learning the reduction from a corpus (GTTM database, Meertens Tune Collections): research-only or unknown licences, classical or Dutch folk material, not marches. Revisit if the family data shows the rule-based gate misjudges songs.

## The first rule (parked 2026-12-01)

- **Easy folded very short notes.** A note folded when it lasted under 0.25 s at Easy tempo and was not on a main beat (2/4 both beats, 3/4 beat 1, 4/4 beats 1 and 3, 6/8 the two dotted-quarter pulses). At most 1 in 3 notes of a bar. It chose by length and position only, so the short note of a dotted figure, which carries the tune, folded away. It replaced "Rejected: optional notes on Easy" (2026-11-30, "Easy is slower, not thinner").

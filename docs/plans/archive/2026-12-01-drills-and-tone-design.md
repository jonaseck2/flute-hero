# Targeted drills and tone — design

Date: 2026-12-01. Status: approved under the parent's overnight authorisation of 2026-11-30 ("targeted
practice", "how do we feedback unclean notes"). Builds on learning levels.

## Intent

Children rarely find their own weak spots. The game already measures, for every note, its pitch offset
in cents, its timing, its grade, how clean the periodic tone is, and squeaks. This feature turns those
measurements into (1) quiet, positive **tone feedback** and (2) an optional **20–40 s drill** after a
song that targets the player's weakest spot. Nothing here changes grades, stars, score, mastery or the
leaderboard.

## Goals

1. Per held note, measure tone: pitch centre (cents), steadiness (cents wobble), clarity (YIN clarity
   mean), attack (clarity in the first 50 ms), squeak.
2. Show clean notes positively: a thin gold ring on the block of a clean note. Unclean notes get no mark.
3. End screen: "Tone: N % clean" and one tip for the most common problem.
4. Weakness model over the last 10 runs per song (and globally): weakest note, weakest transition (note
   pair), air (sharp/flat/wobbly), tonguing (merged repeats), rhythm (consistent early/late on one note
   length).
5. End screen offers one drill button "30 s drill: G → F♯" (skippable; never mid-song).
6. Drill types: note (4× on the beat, then in a short phrase), transition (pair ×4, +10 % tempo per clean
   pass), air needle (hold a long tone with a live cents needle inside a green ±15 cent band for 4 s),
   tonguing (8 tongued repeats), rhythm (the bar with a click).
7. A drill ends with "Nice — try the song again?" and a replay of the bar it came from.

## Non-goals and anti-goals

- Tone never affects grades, stars, score, mastery or the leaderboard.
- No "dirty", "bad tone" or red marks; the absence of a gold ring is the only signal during play.
- Drills are never forced and never interrupt a song.
- No server, no new permissions.

## Constraints

- Cut-offs are guesses until tuned on real recordings: start generous. Clean = |cents| ≤ 25,
  wobble σ ≤ 12 cents, clarity ≥ 0.85, attack clarity ≥ 0.7, no squeak. Constants live in one file.
- Recorder physics: more air → sharper, less → flatter. Tip text follows that.
- Detection pipeline unchanged; the tracker exposes per-frame cents and clarity for the held note.
- English UI; never red; 360 px portrait.

## Approaches considered

| Approach | Decision |
|---|---|
| Score tone into grades | Rejected — would mark correct notes down (anti-goal) |
| Tone as positive-only overlay + drills (this) | **Chosen** |
| Separate "Training" section the child must open | Rejected for now — the end-screen offer reaches them at the right moment; a Training list can come later |

## Design

- `src/game/tone.ts`: `ToneSample` per held note `{ cents, wobble, clarity, attack, squeak }`,
  `isClean(s)`, `toneTip(samples): 'lessAir' | 'moreAir' | 'steady' | 'cover' | 'softStart' | 'softer' | null`
  (most frequent problem).
- `src/game/weakness.ts`: from stored per-run note stats, rank weaknesses with a minimum evidence count
  (≥ 3 occurrences across runs) and pick one drill. Deterministic.
- Store: per song, the last 10 runs' compact note stats `{ midi, prevMidi, grade, cents, clean, dtMs }`.
  Old data without it loads fine.
- `src/game/drills.ts`: drill generators that return a small `Song` (+ drill kind) so the existing
  Practice/Play-along engines and screens run them; the air-needle drill is its own small screen with a
  live needle (reuses the mic + YIN).
- UI: gold ring in `lanes.ts`; "Tone" line + tip + drill button on the end screen; route
  `#/drill/<kind>?…`.

## Verification

- Unit: `isClean` boundaries; `toneTip` picks the dominant problem; weakness ranking with evidence
  thresholds; each drill generator produces a valid song on the 1/12 lattice inside 60–86.
- e2e (fake mic): a run of the e2e song shows gold rings (synthetic tone is clean) and "Tone: 100 %
  clean"; the drill button opens a drill and it can be completed in Practice.
- Real device (parent + kids): play slightly sharp on purpose → "less air" tip; the air-needle drill
  responds to breath.

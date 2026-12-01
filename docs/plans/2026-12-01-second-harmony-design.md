# Second harmony — design

Date: 2026-12-01. Status: the parent's goal ("I sang a second harmony naturally in a choir as a kid —
can I learn it back?"). The technical choices are mine; each is a row in the tracker's Decisions sheet.

## One feature with Play together (parent, 2026-12-01)

Second harmony and the Play-together Duet mode are the same feature: a song with 2+ parts, each part
played by a person or by the app. Solo second harmony = the app plays the melody, you play the second
part. Two players = one plays the melody, the other the second part, the app plays nothing (Duet).
The parts, the harmony generator, the lanes and the per-part scoring are shared; only detection differs:
a part the app plays is a known signal (easier, this design), two human parts need the Duet judge
(play-together plan, Task 6 spike). Implementation: Tasks 10–12 of the play-together plan (merged 2026-12-01). Build order: the app-plays-melody case first, because it is the
same detection problem as the band and ships without the Duet spike; the two-human case follows once
that spike passes. The play-together plan (docs/plans/2026-12-01-play-together.md) carries the
implementation; its Duet tasks gain a 'part played by the app' option.

## Intent

The app plays the melody. The player plays a second voice under it on the recorder. Two tracks:

1. **Learn a song's second part.** A written second voice, or one the app generates, shown in the lanes
   like any song.
2. **Train the skill by ear.** The app plays a melody and the player invents a harmony. Any note that
   harmonises with the melody at that moment scores. Help fades step by step until the player harmonises
   an unknown song with no lanes.

## Goals

- A second-harmony mode on any library or private song, Play along only.
- The melody plays from the phone (or headphones) in a timbre that is not a recorder's.
- Scoring follows the anti-goals: a correct note is never marked wrong; under doubt the note counts.
- A short ladder for the ear track, from hearing intervals to free harmony.

## Non-goals and anti-goals

- No music-theory lessons in text. The ear learns by playing.
- A harmony note that is consonant but not the written one is never marked wrong in the ear track.
- No change to solo play, scores or mastery.

## Approaches

| Approach | Decision |
|---|---|
| **Melody from the speaker, score-informed check of the player's expected pitch** (research section 5, A1: the app knows exactly what it plays) | **Chosen if the synthetic test passes.** The player's part is a third or sixth away from the melody, so the player's pitch region stays clear of the melody's partials. |
| Headphones mode: melody in the ears, the mic hears only the recorder | **Fallback**, always available; every surveyed app recommends it. |
| Cancel the melody from the mic signal (AEC) | Rejected, as in the research (section 3). |

## Design

- **Second part source:** (a) a written second voice (from a scanned or imported sheet, once that
  exists); (b) generated: a third below the melody on chord tones, a sixth below where the third would
  leave the recorder's range, no unisons, octaves or twelfths on scored notes. The generator is shared
  with the Play-together Duet plan (Task 7 there), so it is built once.
- **Detection:** the existing YIN path, with the search window narrowed around the expected harmony
  pitch, plus a check that the detected pitch is not just the melody (melody pitch ± 50 cents is
  ignored). Melody level and timbre set from the synthetic gap table.
- **Ear track ladder:**
  1. *Hear it:* the app plays melody + harmony; the player plays the harmony with lanes.
  2. *Drone:* the melody plays over a held note; the player holds a third or sixth below.
  3. *Parallel thirds:* lanes show only the first note of each phrase.
  4. *Free harmony:* no lanes. A note scores when it is a third, sixth, fifth or octave below the sounding
     melody note, or a chord tone of the phrase's implied chord.
  Each step unlocks from evidence (≥ 85 % over 20 notes on 2 days), like the progression skills, and is
  a skill node in the progression map (H1–H4) when that exists.
- **Feature id** `secondHarmony`, default on once the synthetic test passes; until then only headphones
  mode is offered.

## Verification (closed loop)

- The virtual player renders the harmony part; the synth renders the melody in its non-recorder timbre;
  the mix goes through the offline harness at melody levels −20, −10, −6 and 0 dB against the player and
  speaker delays 0, 40 and 80 ms. The gap table records missed, extra and wrong per cell. Speaker mode
  ships at the loudest melody level with 0 missed and 0 wrong.
- Free-harmony scoring: rendered harmonies at each accepted interval score; a rendered semitone clash
  does not; the melody alone (player silent) scores nothing.
- Human check (tracker): the parent plays a generated second part to one known song with the phone
  speaker, then with headphones.

## Left to the builder

The melody timbre, the chord inference for the free-harmony rule, the ladder's exact help steps.

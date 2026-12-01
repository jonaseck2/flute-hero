---
name: progression
description: Use when touching the skill map, Path stations, Explorer, Ear mode or placement in flute-hero
---

# Progression facts (2026-12-01)

Spec: `docs/plans/archive/2026-12-01-progression-design.md`. Code: `src/progress/` (skills, evidence, stations, placement, cards, echo), screens in `src/ui/` (welcome, pathScreen, stationScreen, exploreScreen, placementScreen, earScreen). One feature id, `progression`, switches off Path, Explorer, Ear and the welcome. Evidence pauses on alto and tenor (the map follows soprano fingering).

## The mastery rule
A node records its last 20 occurrences, the total count and the distinct dates. Mastered: at least 85 % hits over those 20, at least 8 occurrences, on at least 2 dates. P1 is mastered by 3 stars at 100 % tempo on 2 songs on 2 dates. Credited (song, backfill, placement) and mastered never revert. Known = mastered or credited. A gap is a node that is not known, has every prerequisite known and is not ignored.
Hit rules: a note node hits on a first-try note without a squeak (N11 also needs |cents| of 25 or less). Rhythm nodes count only in Play-along, on notes with `dtMs` set, and hit at |dtMs| of 120 ms or less. A missed Play-along note is a miss, not a skip. T4 hits on a slurred first-try onset. E2 counts the notes of runs without Listen. E1 is one occurrence per Ear or placement item.
- Evidence uses the played song (key shift and instrument fit), because fingering depends on the played pitch.
- Song credit: Medium or Hard, 2 stars or more, either mode, credits the song's requirements (note, rhythm and meter nodes) plus T1. T4 is never credited by song, only by the slur detector. Why: a song credit would bypass the detector. Cost if wrong: station 12 stamps later.
- T1 stays credited by song. Why: station 1 has no other route. Cost if wrong: station 1 stamps from one Medium 2-star run.
- Backfill on first Path launch replays stored note stats only when the evidence map is empty. The song credit backfill always runs once.

## Station mapping and deviations from the research table
`stationOf(song)` is the highest station any required node belongs to. 32 library songs (24 original, 8 marches and anthems added by goals) and 5 Path songs added in this plan. Computed placement: 2 jingle-bells; 4 ulv-rav-och-hare, french-branle; 5 blinka-lilla-stjarna, broder-jakob, gubben-noak, ba-ba-vita-lamm; 6 uti-grona-lunden, langdans-fran-skane; 7 nu-gronskar-det, 300-arig-koral, den-blomstertid-nu-kommer, fairy-dance, vysjnij-volotjok; 8 nu-tandas-tusen-juleljus (corrected melody 2026-12-01 has dotted quarters), vinden-gar-i-traden, skye-boat-song, det-stod-en-jungfru; 9 farandole, tra-pa-nalen, imse-vimse-spindel; 10 var-tupp-ar-dod, evighetspolskan; 11 kling-klang, morellis-lesson, the-general-toast; 12 york-fusiliers, road-to-boston, success-to-the-campaign, god-save-the-king, la-marseillaise, british-grenadiers.
- The plan said 24 songs. Main had 32, so the 8 new ones were placed by computed requirements. Cost if wrong: a march one station off.
- N12 sits at station 11 because kling-klang reaches F5.
- K1, T2, T3, T5, P1, E1, E2 do not gate stations.
- Stations 1 and 13 hold Au clair de la lune and Oh! Susanna. Station 8 holds Amazing Grace (2 printed slurs, `~`). Joy to the World and Swing Low compute to station 13 (off-beat quarter = R7). Station 3 and station 12 have exercises only, until a PD source is opened (tracker row 51). Inventing a source is not an option.
- Every station has 2 generated exercises, `ex-<n>-1` and `ex-<n>-2` (`stationExercises`). The station 12 exercise is slurred in pairs, the only way to earn T4 besides Amazing Grace.
- Tunes skipped, with the reason: Hot Cross Buns (the opened 1879 print is a different melody), Mary Had a Little Lamb (opened print has dotted rhythms, station 10), Go Tell Aunt Rhody (PD prints are "Rousseau's Dream"), Old MacDonald and When the Saints (no opened PD print of the familiar tune), Ode to Joy, Greensleeves, Aura Lee, Vem kan segla (not opened: IMSLP needs a click-through).
- Au clair was moved from C to G with doubled note values (same proportions). Two excerpts were cut (Au clair A strain, Swing Low chorus). Each is stated in `LIBRARY_SOURCES.note`.

## The player-model technique (closed loop)
`tests/helpers/playerModel.ts` renders a player who knows exactly a set of skills. `applyRemoval(node, song, opts)` merges the spec's removal for one node into the virtual player (a wrong pitch, a shifted onset, an evened pair, a squeak, a flat tone, tongued slurs). The loop plays each song as a model with and without a node and asks whether evidence marks it known. `SweepRun`, `EchoRun` and `SightRun` are the same classes the screens use, so placement and Ear loops run through the app code path. New nodes get a removal here first.

## Measured gap tables (synthetic, virtual player)
Node evidence (`tests/loop/skills.loop.test.ts`, Play-along Medium, 2 dates x 4 runs; mastered when played / mastered when removed): N1 100/50 (the removal leaves a wrong note on one repeat), N2-N13, T1, T2, T3, T5, R1-R7, K1 100/0, M1 100/0 (aggregate lateness 200 ms), M2 100/50, P1 100/none (an Easy run is not an occurrence). T4 100/0 once the slur detector landed.
Slur detector (3 songs, every second pitch change slurred, 4 frame phases): tongued as a 25 ms dip or a 30, 45 or 60 ms gap, 128/128 tongued and 116/116 slurred at tempo 0.7, 1.0 and 1.4. A 15 ms gap: 94/128 (73.4 %) at 0.7 and 1.0, 91/128 (71.1 %) at 1.4. See recorder-audio.
Placement (`tests/loop/placement.loop.test.ts`, 3 players): beginner station 2, 152 s, cards N2 N4 R2. Station-10 child station 11, 160 s, cards R3 M1 N9. By-ear parent (model lacks R5, R6, R7) station 6, 165 s, cards M1 R5 N9.
- Sight-read credit is per node: a node counts only when its own notes in the excerpt reach the threshold. At 87 % overall the parent had R5-R7 credited before this rule.
- A late note is charged only to its most advanced rhythm node. A note carrying R1 and R7 read late because of the missing R7, and charged R1 too, placed the parent at station 1.
- `echoPassed` (no squeak) is the placement rule. Plain `EchoRun.ok` credited the beginner's squeaked low D.
- Cards: depth = longest prerequisite chain (ascending), then evidence count (descending). A gap at 85 % over 3 or more occurrences gets none. Only nodes with a playable drill qualify (N*, T1, T5, R*, M*, E2).

## Known blind spots
- Squeak from written F#5 up lands above the 2600 Hz detector ceiling and is not flagged. The N12 and N13 removals use a tone low there.
- R6's removal (-0.25 beat, 118 ms at Easy tempo) sits inside the 120 ms limit, so R6 is credited to the by-ear parent.
- M1 is always a card (no 3/4 placement step). At a 15 ms tongue gap 27 % of tongued notes read as slurred, so T4 can be credited early. It errs toward credit.
- A timed-out Ear item records nothing for notes the player never reached (silence is not evidence). The note the player is stuck on counts as unreached.
- Share links and the editor drop `slur` (no codec bit yet). Real tongue gaps, kids' recordings and phone microphones are unmeasured.

- **Harmony nodes H1–H4 (2026-12-01).** The map has 35 nodes. H1 (hear both parts) needs E1, then H2 drone, H3 parallel thirds, H4 free harmony. Evidence: one occurrence per melody note from the ear ladder (`src/harmony/ladder.ts`), same 85 % / 20 / 8 / 2-date rule; written only with `progression` on; not paused on alto/tenor (intervals, not fingering). No station holds H nodes, so placement and stamps are unchanged.

# Progression: Path and Explorer — design

Date: 2026-12-01. Status: approved under the parent's authorisation of 2026-12-01. Input:
[progression research](../research/2026-12-01-progression-research.md). Builds on drills and tone
([plan](2026-12-01-drills-and-tone.md)). Optional links to instruments and goals are listed under
"Integration".

## Intent

The children (11 and 13) want to know what to learn next. The parent plays by ear and wants the
gaps behind the songs they play. One skill map of 31 nodes serves both. **Path** walks it as 13
stations. **Explorer** places the player with a 3-minute check and offers 3 challenge cards.
**Ear mode** is open to both. Free play feeds the same evidence.

## Goals

1. `settings.persona: 'path' | 'explorer' | 'free'`, per device, chosen on a welcome screen and
   changed in Settings. `'free'` is today's app and the default.
2. Skill evidence per node from `NoteStat` (drills plan), with one mastery rule.
3. Path: 13 open stations, a stamp per finished station, credit from existing store data.
4. No empty station: PD tunes from opened sources, generated exercises for the rest.
5. Explorer: a placement check of ≤ 3 minutes, then 3 challenge cards. Ear mode for both.

## Non-goals and anti-goals

- No profiles and no "Who's playing?" screen. One phone is one player (standing decision).
- Nothing locks. A station ahead of the player opens normally with "Ahead of your path — try it
  anyway". A stamp never gates a song, level or theme.
- A mastered node, a credit and a stamp never revert. Nothing shows a lower value than before.
- No fingering question. The children use baroque fingering (teacher's drawings).
- No comparison with another player. No red. No new detector except the two the research names.

## Skill evidence

Every judged note of every run (any persona, song, drill or Ear item) adds occurrences to its nodes. A node records the last 20 occurrences as hit or miss, the total count, and the
distinct local dates seen.

- **Mastered:** ≥ 85 % hits over the last 20 occurrences, ≥ 8 occurrences, on ≥ 2 dates. Bayesian
  knowledge tracing reduced to a threshold (Corbett & Anderson, cited in the research).
- **Credited:** set by a song credit, the backfill or the placement check.
- **Known** = mastered or credited. **Gap** = not known, every prerequisite known, not ignored.
- **Hit rules.** A note node hits on a first-try note without a squeak. N11 also needs |cents| ≤ 25.
  Rhythm nodes count only Play-along notes and hit when the note is graded and |dtMs| ≤ 120.
  `NoteStat` gains optional `firstTry`, `squeak` and `slur` fields. Old stats without them still count
  for note nodes.
- **Two new detectors** (research §2): an articulation flag on each pitch-change onset (slurred = no
  level dip ≥ 6 dB in the 60 ms before and attack clarity ≥ 0.70), and a `listened` flag on a run
  (Listen pressed on that song screen before Start).
- Evidence is recorded for the soprano only. With another instrument (instruments plan) the map
  pauses and Path shows "Path follows soprano fingering".

## Path

The station list (`#/path`) shows 13 rows: number, new skill, stamp, song count and "You are here"
on the first unstamped station. A station screen (`#/path/<n>`) lists its songs with stars, one
review song from an earlier station (rotates by date), the skill exercises and a ≤ 60 s intermission.

**Station done** when every node in its "Done when known" column is known. **Song credit:** a run at
Medium or Hard with ≥ 2★, in either mode, credits every node the song requires. A song requires the
note nodes of its pitches, R1–R7 from its lengths and positions, M1 for 3/4, M2 for 6/8 and R3 for a
pickup. T1 is also credited by song, because station 1 has no other route. T4 is never credited by song. A song sits at the first station whose cumulative node set covers its requirements. A unit
test asserts the research placement of all 24 library songs.

**Backfill.** On the first Path launch, every song with a stored Medium or Hard run of ≥ 2★ credits its
requirements. Stored `NoteStat` runs replay into evidence.

**Exercises.** For every station, `stationExercises(n)` builds 2 songs from the drill engine
(`makeDrill`) over a deterministic 4-bar etude made from the station's notes and lengths. They count
as songs for the credit rule, so station 1 can be completed before any PD tune exists.

The end screen shows "Station N stamp" when a run completes a station.

## Explorer

`#/explore` offers the placement check until it has run once ("Skip" is always there).

**Placement** (`#/placement`, ~3 min, research §4):
1. Range sweep, 20 s. The lowest and highest notes held ≥ 300 ms without a squeak credit the
   diatonic note nodes inside that range (N1–N6, N11–N13). Chromatic nodes need step 2 or 3.
2. Echo ladder, 6 items × 12 s, 1-up/1-down over 8 rungs: B A G step, low D leap, F♯, E5, dotted,
   6/8, F and B♭, C♯. A completed item credits its note nodes and adds an E1 hit. A timeout is a miss.
3. A tune you know, 45 s, through the Record pipeline. Pitches heard ≥ 3 times without a squeak
   credit their note nodes. Rhythm types are logged, not credited.
4. Sight-read without Listen: the highest-station library song whose notes are all credited, Easy
   Play-along. ≥ 85 % hits and ≥ 85 % on time credit its requirements and E2.

`place(result)` returns the credited nodes and a station: the sight-read song's station + 1 if
passed, else that station.

**Challenge cards.** Three gaps, ordered by prerequisite depth and then occurrence count. Each card
holds a drill (`makeDrill` from the node), one song that uses the node with every other requirement
known, and "Not now", which adds the node to `ignored`. With no gaps, the card is Ear mode.

## Ear mode

`#/ear` runs echo items on the same staircase. The synth plays the phrase, the lanes and staff stay
hidden, and `Practice` judges the playback (pitch order, timing ignored). An item that completes
within 12 s adds an E1 hit. "Listen again" replays without counting a miss.

## Welcome and settings

The welcome (`#/welcome`) appears once when `progression` is on: "Follow the path", "Explore from
what I can play", "Just play songs", and "Skip" (= free). Settings gains a persona picker. Home shows the station list (Path), the cards (Explorer) or today's
list (free), with a "Songs" tab.
Feature `progression` off: no welcome, no tabs, no stamps, no Ear entry. Evidence is not recorded.

## Station table

| # | New skill | Done when known | Library songs | PD candidates / exercises | Intermission |
|---|---|---|---|---|---|
| 1 | B A G, quarter–whole, tonguing | N1 R1 T1 | none | Hot Cross Buns, Au clair de la lune, Mary Had a Little Lamb; ex ×2 | echo 3 notes (E1) |
| 2 | C5, D5 | N2 N3 | jingle-bells | Ode to Joy ph. 1 | needle on D5 (T2) |
| 3 | low E, low D | N4 N5 | none | Old MacDonald, Go Tell Aunt Rhody; ex ×2 | soft low D 4 s (T3) |
| 4 | eighths, pickup | R2 R3 | ulv-rav-och-hare, french-branle | — | tonguing ×8 (T1) |
| 5 | E5 half-thumb | N11 | blinka-lilla-stjarna, broder-jakob, gubben-noak, ba-ba-vita-lamm | — | D5↔E5 (T5) |
| 6 | 3/4 | M1 | uti-grona-lunden, langdans-fran-skane | — | echo a waltz bar |
| 7 | F♯, key G | N7 | 6 songs (research §3) | — | G scale with needle |
| 8 | dotted quarter | R4 | vinden-gar-i-traden, skye-boat-song, det-stod-en-jungfru | — | dotted drill |
| 9 | 6/8 | M2 | farandole, tra-pa-nalen, imse-vimse-spindel | — | echo a 6/8 bar |
| 10 | sixteenths, dotted eighth | R5 R6 | var-tupp-ar-dod, evighetspolskan | — | sixteenths +10 % |
| 11 | low C, F, B♭, F5–G5 | N6 N8 N9 N12 | kling-klang | Aura Lee, Vem kan segla | F↔F♯ pair |
| 12 | C♯, A5+, slurs | N10 N13 T4 | none | Joy to the World, Amazing Grace, Greensleeves; ex ×2 | slur pairs (T4) |
| 13 | syncopation | R7 | none | When the Saints, Oh! Susanna, Swing Low; ex ×2 | echo a syncopated bar |

K1, T2, T3, T5, P1, E1 and E2 do not gate a station. They feed intermissions and Explorer cards.

## Skill-node table

Removal: what the virtual player changes to take the skill away.

| Id | Skill | Needs | Occurrence | Removal in render |
|---|---|---|---|---|
| N1 | B A G | — | notes 67, 69, 71 | `wrongAt` B→A |
| N2 | C5 | N1 | 72 | `wrongAt` C5→B4 |
| N3 | D5 thumb off | N2 | 74 | `squeakAt` D5 |
| N4 | low E | N1 | 64 | `squeakAt` E4 |
| N5 | low D | N4 | 62 | `squeakAt` D4 |
| N6 | low C | N5 | 60 | `squeakAt` C4 |
| N7 | F♯4 | N4 | 66 | `wrongAt` F♯→G |
| N8 | F♮4 fork | N7 | 65 | `wrongAt` F→F♯ |
| N9 | B♭4 cross | N2 | 70 | `wrongAt` B♭→B |
| N10 | C♯5 | N3 | 73 | `wrongAt` C♯→C |
| N11 | E5 half-thumb | N3 N4 | 76, \|cents\| ≤ 25 | `centsOffset` +40 |
| N12 | F5–G5 | N11 | 77–79 | `squeakAt` |
| N13 | A5 up | N12 | ≥ 81 | `squeakAt` |
| T1 | tonguing repeats | N1 | note with `prevMidi = midi` | `mergeRepeats` |
| T2 | steady air | N1 | any note: wobble ≤ 12, \|cents\| ≤ 25 | `wobbleCents` 30 |
| T3 | soft low air | N5 T2 | notes ≤ 64, no squeak | `squeakAt` low notes |
| T4 | slurs | T1 | notes marked `slur`: detected slurred | tongue every note |
| T5 | thumb-break | N3 N11 | thumb state changes (≤ 73 / 74–75 / ≥ 76) | `wrongAt` at those notes |
| R1 | quarter–whole | — | lengths 1–4 | `shiftMs` 150 |
| R2 | eighths | R1 | length 0.5 | `shiftMs` on eighths |
| R3 | pickup | R1 | note 0 with pickup | `lateMs` |
| R4 | dotted quarter–eighth | R2 | eighth after 1.5 | evened pair |
| R5 | sixteenths | R2 | length 0.25 | `shiftMs` on sixteenths |
| R6 | dotted eighth–sixteenth | R4 R5 | 0.75 + 0.25 pair | evened pair |
| R7 | syncopation | R4 | start at x.5, length ≥ 1 | shifted to the beat |
| M1 | 3/4 | R1 | graded notes in 3/4 | aggregate only |
| M2 | 6/8 | R4 | graded notes in 6/8 | straight eighths |
| K1 | key accidentals | N7–N10 | notes altered by the key signature | `wrongAt` on them |
| P1 | full tempo | — | Play-along run at 100 % | `tempo` 0.7 |
| E1 | echo a phrase | N1 | Ear or placement item | `wrongAt` one note |
| E2 | sight-read | N1 | first-try notes of runs without Listen | logging check |

P1 is mastered by 3★ at 100 % on 2 songs on 2 dates.

## Integration

- **Instruments** (if merged): evidence only on soprano.
- **Goals** (if merged): PD additions reuse `LIBRARY_SOURCES`. Imported songs count as free play.
  Evidence uses `effectiveSong`.

## Decisions

| Decision | Status |
|---|---|
| No profiles. A per-device `persona` from a skippable welcome. Default `'free'`. | my call, 2026-12-01, revisit |
| Baroque fingering, no setup question. | my call, 2026-12-01, revisit |
| Library stays open. Stamps are visual. Free play counts as evidence. | my call, 2026-12-01, revisit |
| First Path launch credits stations from stored runs and stats. | my call, 2026-12-01, revisit |
| PD tunes only from opened sources. Stations still empty get 2 generated exercises. | my call, 2026-12-01, revisit |
| Placement in 4 steps, ≤ 3 min. 3 challenge cards at a time. | my call, 2026-12-01, revisit |
| Ear mode for both personas, scored by `Practice`. Only echo items in v1. | my call, 2026-12-01, revisit |
| Evidence per node from `NoteStat`. New detectors: articulation (slur) and `listened`. | my call, 2026-12-01, revisit |
| Song credit: Medium or Hard, ≥ 2★, either mode, credits the song's requirements. Replaces "3 songs per station" because stations 1, 3, 12 and 13 have no library song. | my call, 2026-12-01, revisit |
| Mastery window: last 20 occurrences. | my call, 2026-12-01, revisit |
| K1, T2, T3, T5, P1, E1, E2 do not gate stations. N12 sits at station 11 because kling-klang reaches F5. | my call, 2026-12-01, revisit |
| Rhythm evidence only from Play-along. Placement rhythm comes only from the sight-read. | my call, 2026-12-01, revisit |
| Evidence pauses on alto and tenor. | my call, 2026-12-01, revisit |
| One feature id `progression` covers Path, Explorer, Ear and the welcome. | my call, 2026-12-01, revisit |

## Verification

Closed loop per part (`.claude/rules/closed-loop.md`):

- **Evidence:** per node, a clean render on 2 dates → mastered, the removal → not mastered. A gap
  table prints detected vs expected.
- **Slur and Listen:** tongued vs slurred renders give a confusion table. Runs with and without Listen
  add E2 occurrences only without it.
- **Stations:** all 24 library songs at the research station. Every station has ≥ 1 song or 2
  exercises. A fixture store through station 10 is stamped 1–10 on first launch.
- **Placement:** player models (beginner, station-10 child, by-ear parent) played by the virtual player
  through all 4 steps land at stations 2 and 11, and the parent's cards include N8 or N9 and R4 or E2.
- **e2e:** fake-mic WAVs complete Path station 1 and show station 2 as current. One Ear item is
  scored. `progression` off leaves no trace.

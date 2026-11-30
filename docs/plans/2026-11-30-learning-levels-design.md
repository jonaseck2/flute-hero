# Learning levels — design

Date: 2026-11-30. Status: approved 2026-11-30. Builds on v1 ([design](2026-11-30-flute-hero-design.md)).
Research: [gamification research](../research/2026-11-30-gamification-research.md).

## Intent

v1 lets the two children (11 and 13) play their songs and get calm feedback. This step makes them want
to play **harder songs** and play **longer**, and it teaches them to **read new school sheets faster**.
One idea carries all of it: the difficulty level is a learning ladder, not only a speed setting.

| | Easy | Medium | Hard |
|---|---|---|---|
| Tempo (default of the slider) | 70% | 85% | 100% |
| Required notes | main notes only, the rest are optional bonus notes | all | all |
| Baroque fingering legend for the next note | shown | hidden | hidden |
| Falling blocks vs staff | blocks bright, staff dim | equal | staff leads, blocks fade to outlines |
| Perfect window | ±150 ms | ±100 ms | ±60 ms |

The staff toggle works on every level. On Hard the child reads the staff, which is the reading practice
the parent asked for.

## Goals

1. A level choice (Easy, Medium, Hard) on the song screen that sets tempo, required notes, legend,
   staff emphasis and Perfect window. The tempo slider stays, under "Mer", and the level sets its default.
2. Judgement labels: Perfect, Great, Good, **Close**. A miss gets no label, sound or colour.
3. Score with a combo multiplier that steps down on a miss instead of resetting.
4. A per-song, per-level mastery percentage that never goes down.
5. A personal leaderboard per song and level: the player's own 5 best runs with date and score.
6. A dim staff that scrolls sideways in the lane area, toggled on and off.
7. A baroque fingering legend for the next note on Easy.
8. "Ready for Medium?" offered after 3 stars on a level. The player decides.
9. Loop the 4 hardest bars after a run.
10. A soft weekly goal, configurable, default 5 days with 10 minutes of playing (decided 2026-11-30),
    and occasional surprise colour themes.

## Non-goals and anti-goals

- No comparison between siblings, and no shared ranking. Each phone is one player (v1 decision).
  Research links sibling comparison to conflict, hardest on the younger child.
- No "Poor" or "Miss" label, no fail state, no letter grades, no streak that can be lost.
- No locking of songs behind progress. Every song and level is open from the start.
- A score, mastery or rank is never shown as lower than before. A run that drops off the leaderboard
  disappears without a message.
- All v1 anti-goals still hold: no red, and a correctly played note must never count as wrong.

## Constraints

- Detection is unchanged (v1 YIN, tracker, 10 ms level). Every judgement window leans toward the player.
- The **hit window stays ±250 ms on every level** in Play along, because microphone latency and jitter
  need it. Only the Perfect band narrows.
- Storage stays in `localStorage` key `flute-hero.v1`. New fields are added so that v1 data still loads.
  Old progress (`best`, `last`, `plays` per song and mode) is kept and shown as before.
- Phone first, portrait 360 px. The staff, the blocks and the legend share the lane area without
  covering the "Nästa / Du" header.
- Swedish UI strings in `src/i18n/sv.ts`, short and matter-of-fact.

## Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| Levels as tempo presets only | Simple, but teaches nothing new and duplicates the slider | Rejected |
| Levels as a learning ladder (this design) | Each level changes what the player looks at and must play | **Chosen** |
| Guitar-Hero clone (Poor/Miss, fail meter, Star Power) | Familiar, but shames mic errors and Star Power needs a free hand | Rejected (research) |

## Design

### Level

`type Level = 'easy' | 'medium' | 'hard'`, stored per song as the last level used, default `easy`.
`LEVELS: Record<Level, { tempo: number; perfectMs: number; legend: boolean; staff: 'dim' | 'equal' | 'lead' }>`.

### Main notes on Easy

A note is **main** when it starts on a strong beat (beat 1 of the bar, or the middle beat of a 4/4 or
6/8 bar, with `pickupBeats` taken into account) or lasts at least 1 beat. If that marks fewer than 50%
of the notes, add the longest remaining notes until 50% are main. Optional notes are drawn smaller and
paler. Playing one earns a bonus. Skipping one has no effect on stars, mastery or combo.

### Judgement

Play along, for an onset of the right pitch, by `|Δt|`:
- `≤ perfectMs` → Perfect
- `≤ 2 × perfectMs` (at most 200 ms) → Great
- `≤ 250 ms` → Good
- **Close:** the right pitch between 250 and 400 ms off, or a pitch 1–2 semitones from the target
  within 250 ms. Close does not resolve the note. A correct onset may still follow within the window.

Practice has no timing: the first correct onset is Perfect, a correct onset after a Close or a wrong
note is Good. A neighbouring note shows "Close" with the v1 hint ("Lite högre ↑").

Labels pop above the hit line in the note's own colour, Close in neutral grey. A squeak (+12) still
shows "Blås mjukare".

### Score, combo, stars, mastery

- Points: Perfect 100, Great 70, Good 40, Close 10, optional note played 50.
- Multiplier ×1 → ×2 → ×3 → ×4, up one step after every 8 Perfect/Great/Good in a row. A missed
  required note steps it down one step (never below ×1). Close holds it.
- Stars per run and level (v1 rule, on required notes): first-try share ≥ 0.90 → 3, ≥ 0.70 → 2, else 1.
- **Mastery %** per song and level = the best run's share of required notes judged Good or better,
  weighted Perfect 1.0, Great 0.85, Good 0.7. Stored as the maximum ever reached.
- The end screen shows stars, score, the best combo, the mastery % (and "+N %" only when it rose),
  and the leaderboard.

### Personal leaderboard

Per song and level: the 5 best runs by score, each `{ score, stars, date, perfect, great, good }`.
The end screen lists them. A new entry is highlighted ("Nytt rekord!" when it is first). A run below
the 5th is not shown.

### "Ready for Medium?"

After a run with 3 stars on Easy (or Medium), the end screen offers "Redo för Medium?" with one button.
It is offered at most once per song and level until the player has tried the next level.

### Staff

- A band across the middle third of the lane area, scrolling right to left. A treble clef and the
  song's key signature sit fixed at the left. A vertical playhead sits at 30% of the width.
- Note heads at written pitch with stems, ledger lines and accidentals; rhythm drawn as filled or open
  heads only (no beams in v1 of the staff). Bar lines from the time signature.
- The note at the playhead is filled in its lane colour, the rest in ink at the level's opacity.
- Emphasis: Easy staff 30% opacity, blocks 100%. Medium both 70%. Hard staff 100%, blocks as 40%
  outlines.
- Toggle "Noter" on the play screen, remembered per device.

### Fingering legend (baroque)

A small soprano recorder drawing beside "Nästa": thumb hole plus holes 1–7 (6 and 7 double), filled,
open or half (thumb half-hole for the upper octave). A data table covers written C4–D6 including sharps
and flats, from a standard baroque soprano chart. The builder checks two entries against the teacher's
drawings on the children's sheets: F♯ (Fiss) and G♯ (Giss). Shown on Easy, and on any level by a long
press on "Nästa".

### Loop the hardest bars

After a run, the end screen offers "Öva svåraste takterna": the 4 consecutive bars with the lowest
weighted judgement. They play in Practice on a loop until two passes in a row are all first-try, then
the game says "Klart! Spela hela låten?".

### Weekly goal and surprise themes

- The goal is configurable in a small settings sheet on the song list: minutes per day (5, 10, 15, 20)
  and days per week (1–7). Default 10 minutes, 5 days (decided 2026-11-30).
- A day counts when the player played at least the set minutes of song time that day. The song list
  shows a small ring "2 av 5 dagar denna vecka". A finished week shows a short "Veckans mål klart". A missed
  week shows nothing, and the next week starts at 0.
- Three extra colour themes unlock at random moments: after a session that adds to the week, with a
  chance of 1 in 4, at most one per week. The unlock is announced once on the end screen. Themes only
  change colours.

### Storage

`flute-hero.v1` gains: `levels: Record<songId, Level>`, `runs: Record<"songId:level", Run[]>` (top 5),
`mastery: Record<"songId:level", number>`, `themes: { unlocked: string[]; active: string }`, `goal: { minutes: number; days: number }`
(default `{ minutes: 10, days: 5 }`), `practiceSeconds: Record<isoDate, number>`, `offers: Record<"songId:level", true>`. A v1 file
without these fields loads with empty defaults. `isValidSong` is unchanged.

### Decisions after the builder check (my calls, 2026-11-30)

1. **Modes.** Score, combo, judgement labels, mastery and the leaderboard belong to **Play along**.
   Practice stays the calm learning mode: stars and the v1 progress only, plus Close hints. On Easy,
   Practice waits only for main notes: an optional note may be played or skipped, and the next main
   note is accepted while an optional one is pending.
2. **Tempo counts.** Each run stores its tempo. Mastery and the leaderboard take only runs at or
   above the level's default tempo. A slower run still gets stars and shows "Övningstempo" on the end
   screen, so practising slowly is fine but the ladder stays honest.
3. **End screen.** It shows the run's score, best combo and stars, and the leaderboard with the new
   run highlighted if it entered. It never shows a difference to the best, a lost rank, or "+N %"
   unless mastery rose. Older entries moving down one place is accepted: the player caused it.
4. **Weekly goal data.** `practiceSeconds: Record<localIsoDate, seconds>`, counting wall-clock
   seconds while a Practice or Play along run is listening (not Listen, not the record screen).
   Weeks start on Monday, local time. A "session that adds to the week" is a finished run on a day
   that reached the goal minutes. The theme draw takes an injectable random source. The settings
   sheet on the song list holds the goal and a theme picker for unlocked themes.
5. **Staff.** On by default on every level. On Hard the staff is always shown and the toggle hides
   the blocks instead. The setting is stored as `settings.staff: boolean` in `flute-hero.v1`.
6. **Latency.** A per-device offset `settings.latencyMs` (default 0, bounded −150…+150) is subtracted
   from onset times. After each Play along run it moves halfway toward the median signed Δt of that
   run's Perfect/Great/Good hits. Mic lag therefore does not make Hard's Perfect unreachable.
7. **Fingering check.** The teacher's Fiss and Giss drawings are photos in the parent's uploads
   (`/Users/jonasahnstedt/.claude/uploads/a0d708f1-8d66-445b-b603-c3a3a3a5de85/`, the
   "300-årig Koral" and "Pavane" sheets). The builder reads them; the photos are never committed.
   The table follows a standard baroque soprano chart. The children confirm on the phone.
8. **Close window.** A hit on any unresolved note takes precedence over a Close. A neighbour-pitch
   Close does not resolve the note and breaks its first try. A right-pitch onset 250–400 ms late
   resolves the note as Close (played, not first try) if no later note of that pitch is unresolved
   within its own window. A note is swept as missed at +400 ms plus the 0.1 s lag.
9. **Where mastery shows.** The song screen shows best stars and mastery for the selected level.
   The song list shows each song's highest mastery as a thin bar with the level letter (E, M, H).

### Verification

- Unit: level table; main-note selection on the 24 library songs (≥ 50% main, all on the 1/12
  lattice); judgement boundaries for each level (149/151 ms on Easy, Close at 300 ms, a neighbour note
  at 1 and 3 semitones); multiplier steps; mastery never decreases; leaderboard keeps 5 sorted;
  weekly goal across a week boundary; storage loads a v1 file unchanged; the fingering table covers
  60–86 with F♯ and G♯ matching the teacher's drawings.
- e2e (fake microphone): Easy run of the e2e song shows the fingering legend and ends with stars,
  a score and one leaderboard row; the staff toggle shows and hides the staff; Hard hides the legend.
- Real device: the children play one song on each level.

## Left to the builder

Exact colours and motion of the labels, the staff's line spacing, the drawing of the recorder legend,
the three theme palettes, and copy within the anti-goals.

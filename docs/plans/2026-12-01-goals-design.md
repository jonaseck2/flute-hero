# Your goals — design

Date: 2026-12-01. Status: approved under the parent's authorisation to decide (2026-12-01). Builds on
drills and tone ([plan](2026-12-01-drills-and-tone.md)): the feature registry, the virtual player
`renderPerformance(song, opts)`, the offline harness `runOffline` and `makeDrill`.

## Intent

The parent's goals are "Anthem" from the musical Chess and the marches of Colonization (1994).
"Anthem" is copyrighted: the parent enters it on the device from their own sheet music, and it never
enters the repo. The marches are public domain ([research](../research/2026-12-01-colonization-marches.md))
and come from PD fife books, never from the game.

## Goals

1. **Song entry.** A note-entry editor (tap a note and a length, Listen preview, undo) and import of
   MIDI and MusicXML. Such songs are private and share by link like recordings.
2. **Goal songs.** Up to 3 pinned goals. Each goal has a 5-step milestone ladder: Phrase 1 learned, All
   phrases learned, Easy 3★, Medium 3★, Hard 3★ (100 % tempo). A chart shows 8 weeks of mastery.
3. **Phrases.** Practice loops phrase A, then B, then A+B, pair by pair, then the whole song.
4. **Transpose.** A ±12 semitone control per song and a "Best key" button.
5. **March drills.** Two drill kinds, dotted rhythm and crisp tonguing, with a snare-like march click.
6. **Concert mode.** A whole run on a minimal screen, recorded and played back with the score. The
   last 5 are kept per song. Share exports the audio file.
7. **Colonization library.** Up to 11 tunes, each from a PD source the implementer opened and read.

## Non-goals and anti-goals

- No copyrighted melody in the repo, its tests, fixtures, e2e WAVs, screenshots or commit messages.
- No server and no upload. A recording leaves the phone only through the OS share sheet or a download.
- Milestones and the chart never show a value lower than before (never shaming).
- No polyphony: import reduces a part to one line.
- The alto and tenor instruments plan is separate. This plan defines only `instrumentRange()`.

## Design

**Feature ids** (all default on): `songEntry`, `goals`, `phrases`, `transpose`, `marchDrills`,
`concert`. A switched-off feature renders nothing.

**Song entry.** A pure editor reducer drives `#/entry`: a 27-key strip (written 60–86, lane
colours), a length row (4, 2, 1, 1/2, 1/4, 1/3 beats, dot, tie, rest), a staff preview, Listen, Undo
and Save. The MIDI reader handles SMF format 0 and 1 and keeps the top line of a polyphonic track. The
MusicXML reader uses `DOMParser`, and a small local ZIP reader opens `.mxl` with
`DecompressionStream('deflate-raw')`. Both quantise to the nearest 1/12 beat, shift by octaves into
the instrument range, then use `bestKey` if octaves are not enough. A picker lists tracks or
part/voice pairs with note counts. The result must pass `isValidSong`.

**Song identity.** Entered and imported songs keep `source: 'recorded'` and gain an optional
`origin?: 'mic' | 'editor' | 'midi' | 'musicxml'`. Share links do not change.

**Goals.** The store gains `goals: string[]` (max 3), per-song phrase progress and a per-week best
mastery. `milestones(store, song)` returns 5 booleans. The song list shows goal songs first with a
5-dot ladder. The chart is 8 inline-SVG bars. Goal songs win ties in drill selection, and the
weekly-goal ring shows a "Next goal step" line.

**Phrases.** `splitPhrases(song)` walks bars, with the pickup in phrase 1. A phrase closes at the
first bar line from bar 2 where the bar ends in a rest of ≥ 1 beat or a note of ≥ 2 beats, and at bar
4 in any case. A 1-bar last phrase joins the previous one. A phrase is learned after 2 consecutive
loop passes with every note right at the first try.

**Transpose.** `transposeSong(song, k)` shifts notes by k and moves `keySig` by 7k on the circle of
fifths. `bestKey(song, range)` picks the k in −12..12 that fits the range with the fewest sharps or
flats, then the fewest out-of-key notes, then the smallest |k|. `instrumentRange()` returns
`{ low: 60, high: 86 }` (soprano C4–D6 written) until the instruments plan lands. One function,
`effectiveSong`, applies the stored shift for play, Listen, concert and share.

**March drills.** `Weakness['kind']` gains `'dotted'` and `'crisp'`, and `makeDrill` builds
dotted-pair bars and sixteenth runs. Songs tagged `march` always offer both. The march click is a
30 ms bandpassed noise burst on each beat.

**Concert.** `#/concert/<id>` shows the title, a bar counter and the next note, large. `MediaRecorder`
records the mic stream, and the run timeline is saved with it in IndexedDB: 5 per song, 100 MB total,
6 minutes per recording. Playback drives the lanes from `audio.currentTime`. Share uses
`navigator.share({ files })`, else a download.

**Library.** Each new song has an entry in `LIBRARY_SOURCES` (URL, edition, page). A tune without an
opened, readable PD source stays out and goes to the tracker.

## Decisions

| Decision | Status |
|---|---|
| Keep `source: 'recorded'` and add `origin`, instead of a new `'imported'` source. A new source would need a codec version bump and changes at 4 call sites. | my call, 2026-12-01, revisit |
| Own MIDI, MusicXML and ZIP readers, no npm dependency. The subset needed is < 400 lines. | my call, 2026-12-01, revisit |
| A polyphonic import keeps the top line. | my call, 2026-12-01, revisit |
| Progress and mastery are shared across keys of one song. | my call, 2026-12-01, revisit |
| A phrase is learned after 2 consecutive all-first-try passes. | my call, 2026-12-01, revisit |
| The weekly chart shows the best mastery of each week, as 8 bars. | my call, 2026-12-01, revisit |
| Goals favour drills and add a "Next goal step" line. Goal practice minutes are not weighted higher. | my call, 2026-12-01, revisit |
| Concert storage: 5 per song, 100 MB total, 6 min per recording. | my call, 2026-12-01, revisit |
| Concert audio is not tested for content in unit tests (no `fake-indexeddb` dependency). Pruning is a pure function, and IndexedDB is tested in e2e. | my call, 2026-12-01, revisit |
| Colonization tunes come from Cushing (1805), Emmett and 19th-century anthem books only. | parent, 2026-12-01 |

## Verification

The closed loop (`.claude/rules/closed-loop.md`) per feature:

- **songEntry:** a MIDI file and a MusicXML file written from every library song import back equal to
  the song. An entered song played by the virtual player is detected 1:1 by the offline harness.
- **goals:** virtual-player runs fed through `Practice` and `PlayAlong` advance the milestone ladder
  in order.
- **phrases:** the splitter covers every library song. Each phrase, rendered and detected offline,
  completes in `Practice` with every note at the first try.
- **transpose:** songs transposed by +2 and −5 are detected 1:1 offline, and `bestKey` fits every
  library song.
- **marchDrills:** a run with late dotted notes produces `'dotted'`. A sixteenth run measures the
  highest bpm with 1:1 onsets, and that number is recorded. The click mixed into a performance leaves
  the detected onsets unchanged.
- **concert:** a fake-mic e2e records a blob, and the decoded duration is within ±0.5 s of the run.
  At least 90 % of its notes are detected offline.

Human checks for the tracker: the editor on a phone, an `.mxl` from MuseScore, and the share sheet on
Android.

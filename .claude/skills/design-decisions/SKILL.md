---
name: design-decisions
description: Use when changing scoring, feedback wording, levels, UI language, the song library or accompaniment in flute-hero
---

# Design decisions and rejected options

Each entry gives the rationale, so a later session can tell when it no longer holds.

- **Players.** Two children aged 11 and 13, plus a parent. Each child has their own Android phone, so one browser is one player and there are no profiles. The look is polished, never childish.
- **Never shaming.** No red, no fail sound, no "game over". A score, rank or mastery is never shown as lower than before. A correctly played note must never count as wrong. When the detector is unsure, it leans toward the player.
- **UI language: English** (parent, 2026-11-30). Swedish was my inference from the sheets and has been reverted. Song titles stay as written.
- **Rejected: a "Poor"/"Miss" label.** Microphone errors would shame correct notes. The labels are Perfect/Great/Good/Close, and a miss gets no label.
- **Play along follows the player (parent, 2026-12-01).** From the kids' first session: Practice won because it waits; Play along was too slow for known songs on Hard and too fast for new ones on Easy. "Follow me" (`followTempo`, default on) moves the song between 50 and 150 %. Start tempo = the last followed average on that song and level (`pace` slice). Drums and march click force Follow off (scheduled ahead). With Follow on, a constant lag is not graded late: timing grades measure steadiness. Leaderboard and mastery use the run's real average tempo. Key picker in More: one button per playable key with range and half-thumb count; a minor-key song is named by its last note.
- **Fingering chart is large and dimmed (parent, 2026-12-01).** During a run the next note's chart sits in `.stage`, right edge, from the top to the hit line, opacity 0.28, `pointer-events: none`. It replaced the 72 px chart beside "Next". It follows `view.hitY` every frame because the stage grows after the run starts. Same rules as before decide when it shows (`legend` feature; always on Easy, 3 s after a long press on Next). e2e: `e2e/big-fingering.spec.ts`.
- **Two British Grenadiers (2026-12-01).** `british-grenadiers` is the fife version (Kerr, D, 2/4, sixteenth flourishes), titled "(fife)". `british-grenadiers-song` is the kids' school version (Chappell 1859 p. 152, G, 4/4). The parked Easy fold was judged on the fife version; the kids know the song version. folktunefinder X:2017 decorates bars 13-15 and the Barry Lyndon fife ABC (thesession 6850) has a shorter B part; neither is used.
- **PARKED 2026-12-01 (parent): Easy version is off for everyone** (`parked: true` in `src/features.ts`: `isOn` returns false, no settings row, stored `true` ignored). On the parent's phone the folded British Grenadiers was unrecognisable: it dropped main notes. Likely cause: the rule folds by length alone, and the short note of a dotted figure (dotted eighth + sixteenth) carries the tune. A fix must judge melodic weight (pitch contour, a note that starts a phrase or a leap), and a closed-loop test must prove the folded tune still matches its original with `matchSong`. Roadmap: Later. The rule below is what was parked.
- **Easy folds very short notes (parent, 2026-12-01).** Replaces "Rejected: optional notes on Easy" (2026-11-30, "Easy is slower, not thinner"): a song with much flair, such as The British Grenadiers, was out of reach of the kids. Medium and Hard still require every note. Rule in `src/game/easyVersion.ts`: a note folds when it lasts under 0.25 s at Easy tempo and is not on a main beat (2/4 both beats, 3/4 beat 1, 4/4 beats 1 and 3, 6/8 the two dotted-quarter pulses). Its length goes to the note before it (to the note after it at the very start). At most 1 in 3 notes of a bar fold, shortest and weakest first. Toggle: `easyVersion`. Chip "Easy version" shows when something folded.
- **Rejected: sibling leaderboard.** Research links sibling comparison to conflict, hardest on the younger child. The leaderboard shows only your own runs.
- **Rejected: browser echo cancellation and noise suppression.** They distort sustained recorder tones. For the band, use score-informed detection and low voicings, with headphones as the fallback (docs/research/2026-11-30-polyphonic-detection-research.md).
- **Rejected: an ML pitch model (CREPE).** YIN measured 95–100% (see recorder-audio).
- **Library.** Public-domain melodies only. Five songs written from memory were removed as unreliable; re-add them only from a verified source. Copyrighted school songs are recorded by the family and never committed.
- **Tone feedback** never changes grades or score. It only rewards clean notes (gold ring).
- **Instruments.** Soprano, alto and tenor are a per-phone setting. Alto reads at sounding pitch with baroque F fingering; tenor uses soprano fingering one octave lower. A song moves by octaves (alto also by a fifth) to fit the instrument. The shifted copy is never stored, progress stays keyed by the song, and run stats are stored in original pitch. Rejected: converting only at the detector (the lanes and legend would show the wrong notes), and separate song copies per instrument (progress would split).

## Your goals (2026-12-01)

Each row: decision, why, cost if wrong. All were "my call, 2026-12-01, revisit" unless a ruling says otherwise.

- **Song origin.** Entered and imported songs keep `source: 'recorded'` and add `origin: 'mic' | 'editor' | 'midi' | 'musicxml'`. Why: a new `'imported'` source needs a share-codec version bump and changes at 4 call sites. Cost: `source` alone does not say how a song arrived.
- **Own readers, no dependency.** MIDI, MusicXML and ZIP readers live in `src/entry/`. Why: the needed subset is under 400 lines, and the ZIP reader has a decompression cap (a zip bomb was found in review). Cost: exotic files fail with "No melody found".
- **Polyphonic import keeps the top line.** Why: the recorder plays one voice and the melody is usually on top. Cost: a melody in an inner voice is lost, so the picker lists every line.
- **Progress and mastery are shared across keys of one song.** Why: transposing is a fitting aid, so splitting progress would punish it. The shift is stored by song id in `transposes`.
- **A phrase is learned after 2 consecutive all-first-try passes.** Why: one pass can be luck. Phrase flags are keyed by index, so an edit that moves boundaries can shift Learned marks. Accepted: songs rarely change after learning.
- **Weekly chart: best mastery of each week, 8 bars.** Never shows a lower value than before.
- **Goals favour drills.** Met by a "Quick drill" link on the song list. It picks across songs and goal songs win ties. It is the only cross-song drill entry. Goal practice minutes are not weighted higher. Toggle: `drills`.
- **Concert storage: 5 per song, 100 MB total, 6 min per recording.** Pure `prune`, unit-tested. IndexedDB is tested in e2e, not unit tests (no `fake-indexeddb` dependency).
- **Concerts do not record runs or goal progress** (ruling). Why: the spec is silent and a concert is for listening back. Cost if wrong: one `recordResult` call.
- **Copyrighted goal songs stay on the device.** The parent enters them in the editor or imports a file. They are never in the repository, a fixture, a screenshot or a commit message. "Anthem" is never named in code.
- **March click plays at -18 dB relative to the tone RMS** (ruling). Why: Hard Perfect is ±60 ms and -12 dB still shifts 2 of 99 onsets (recorder-audio has the table). Cost if wrong: too quiet on a phone speaker. The kids test it.
- **Crisp weakness counts only when the source song's sixteenth is at least 125 ms (120 bpm or slower)** (ruling). Why: the detector misses faster sixteenths, so the evidence above that is noise. Parked: the gate uses `song.bpm`, not bpm times tempo.
- **March tags** also sit on Successful Campaign, Morelli's Lesson and To Arms (ruling), because they are marches.
- **Wilhelmus is dropped** (ruling) until the song model supports meter changes. Why: its mixed meter breaks bar features. Cost: one anthem missing.
- **LIBRARY_SOURCES rule.** Every library song added from 2026-12-01 carries a `LIBRARY_SOURCES` entry (URL, edition, page, date transcribed) citing an opened, readable public-domain source. A tune without one stays out. Not found, so not added: Reveille, Love Forever, Marcha Real. Citations name the transcription actually read (an ABC file), not the book behind it.
- **Path songs (2026-12-01).** A song sits where `stationOf` puts it, never where the spec table guessed. Allowed edits, each stated in the source note: transposition, doubling every value (2/4 in eighths written as 4/4 in quarters), an excerpt of whole strains, a rest that restores a short bar. Rhythm and pitches stay as printed. A hymn or banjo-book soprano line is a valid source. Not added, with the reason: Hot Cross Buns (the 1879 Baby's Bouquet tune is a different street cry; the B-A-G tune was not found in an opened PD print), Mary Had a Little Lamb (the opened 1927 print has dotted rhythms and lands at station 10, not 1), Go Tell Aunt Rhody (PD prints are "Rousseau's Dream" with dotted rhythms), Old MacDonald and When the Saints (no opened PD print of the familiar tune), Ode to Joy, Greensleeves, Aura Lee, Vem kan segla (not opened in this pass; IMSLP downloads need a click-through the agent may not bypass). Stations 3 and 12 still have exercises only.
- **Parked minors.** F#/Gb spelling can differ between a drill and play when signs oppose (pitch is identical). A milestone reached and lost before a list render is not stored. `goalMilestones` keys of unknown song ids are not purged. The click assumes zero output latency.

## Fife & drum (2026-12-01)

- **Drum tier follows the combo** (`Combo.multiplier`). Why: one streak concept, and a miss already steps down one tier and stops at x1, so the drums never go silent. Tier is read per bar, because a pattern cut mid-bar sounds wrong. Tempo is fixed when the run starts.
- **Default off** (toggle `fifeDrum`). Why: speaker drums reach the microphone, and a rough feature must never block the rest.
- **Fallback is cap, else headphones.** Why: the volume cap (0.125) is the highest level the gap test passes. If no level passed, drums would play only with the headphones toggle on. -10 dB passed, so `HEADPHONES_REQUIRED` is false and the toggle only turns masking off.
- **Rejected: OfflineAudioContext in tests.** Why: it is absent in Node, and a second render path can drift from the app. Voices are pre-rendered PCM that the test and the app both play. Revisit if a test must run in a browser only.
- **Rejected: browser echo cancellation.** Why: it also removes the recorder's own tone.
- **Keep the 30 ms mask on although synthesis shows no gain at -10 dB or lower** (ruling). Why: a real speaker adds room reverb and phone gain control, which synthesis cannot reach. Cost if wrong: +17 ms onset lag p50 on notes that coincide with a drum. Revisit with the kids' phone test.
- **Tasks 1 and 2 ran in parallel and share `DRUM_MASK_MS`** (ruling). Why: disjoint files, and the controller reconciles one constant. Cost: one merge.
- **`getOutputTimestamp` already includes output latency** (ruling), so the mask time adds none to it. The fallback adds `outputLatency + baseLatency`. Cost if wrong: mask offset by one output latency. The phone test settles it.
- **Cap 0.125 and default volume 0.6 x cap.** Why: 0.125 is the -10 dB pass level at 0 dB speaker loss. Cost if wrong: drums too quiet on a phone speaker, or too loud if speaker loss is below 0 dB. The kids test it.

## Progression: Path, Explorer, Ear (2026-12-01)

Every entry below is "my call, 2026-12-01, revisit". Facts and measured tables are in the `progression` skill.

- **No profiles. A per-device `persona` (`path`, `explorer`, `free`) from a skippable welcome, default `free`.** Why: one phone is one player (standing decision). Cost if wrong: a shared phone shows one player's path.
- **Baroque fingering, no setup question.** Why: the children use the teacher's baroque drawings. Cost if wrong: German-fingering players get false gaps at F, B flat.
- **The library stays open. Stamps are visual. Free play counts as evidence.** Why: a lock would punish a child who wants a song. Nothing is hidden and no value is shown lower than before.
- **The first Path launch credits stations from stored runs and stats.** Why: both children have played for weeks. Replay of stored stats only when the evidence map is empty. Cost if wrong: a player who played before choosing Path keeps only live evidence.
- **PD tunes only from opened sources. Stations still empty get 2 generated exercises.** Why: five songs written from memory were removed as unreliable. Stations 3 and 12 stay exercises-only until a source is opened (tracker row 51). Inventing a source is rejected.
- **Placement in 4 steps, 3 minutes at most. 3 challenge cards at a time.** Why: a child's attention. Cost if wrong: placement misses a gap the card rule then finds in play.
- **Ear mode for both personas, scored by `Practice`. Echo items only in v1.** Why: one code path (`EchoRun`) serves the screen and the loop test. Timing is ignored, so a rhythm slip never fails an ear item.
- **Evidence per node from `NoteStat`. New detectors: articulation (slur) and `listened`.** Why: the research names exactly these two as missing. No other detector was added.
- **Song credit replaces "3 songs per station".** Why: stations 1, 3, 12 and 13 had no library song. Medium or Hard, 2 stars or more, either mode.
- **Mastery window: last 20 occurrences, 85 %, 8 occurrences, 2 dates.** Why: the threshold form of knowledge tracing. Cost if wrong: too slow or too fast a stamp, tuned from the kids' data.
- **K1, T2, T3, T5, P1, E1, E2 do not gate stations. N12 sits at station 11.** Why: they measure style, not a first step. kling-klang reaches F5.
- **Rhythm evidence only from Play-along. Placement rhythm only from the sight-read.** Why: Practice ignores timing, so a Practice note says nothing about rhythm.
- **Evidence pauses on alto and tenor.** Why: the map follows soprano fingering. Path shows "Path follows soprano fingering".
- **One feature id `progression` covers Path, Explorer, Ear and the welcome.** Why: a partial switch leaves half a screen set. Off means no welcome, no tabs, no stamps, no evidence.
- **Ruling: judged Play-along hits keep the judgement's own `firstTry`.** Why: a wrong note before the hit is struggle, and existing drill offers must not change. Cost if wrong: progression evidence slightly stricter than the research rule.
- **Ruling: P1 tracks `{date, songId}` hits.** Why: the spec asks for 2 songs on 2 dates. Cost if wrong: a slightly larger store slice.
- **Ruling: R7 is not counted in 6/8 and R1 counts whole-beat lengths only.** Why: the spec table is silent. Cost if wrong: a few rhythm occurrences uncounted.
- **Ruling: T4 only from the slur detector, T1 by song.** Why: see the progression skill. A song credit would bypass the detector, and station 1 has no other route.
- **Ruling: at a 15 ms tongue gap 27 % of tongued notes read as slurred, accepted.** Why: it errs toward credit and never marks a correct slur wrong. Cost if wrong: T4 mastered early for very legato tonguers. Measure real tongue gaps.
- **Ruling: a timed-out Ear item records nothing for notes never reached.** Why: silence is not evidence and never shames. Cost if wrong: E-node evidence accumulates slower.
- **Ruling: the sight-read credits a node only when that node's own notes reach the threshold.** Why: the by-ear parent got R5 to R7 credited at 87 % overall while lacking them. Cost if wrong: slower placement credit.
- **Ruling: the cards may point at R5 beside R4 and E2.** Why: R5 is a real, measured gap once withheld correctly. Cost if wrong: none, the card names a true gap.
- **Ruling: the welcome's non-primary options are ghost buttons with the same left alignment as the primary one.** Why: a screenshot showed greyed options read as disabled and text alignment differed per button.

## Rejected: sheet scanning (2026-12-01)

A local scanner for photos of school sheets was measured on 19 songs from the family's photos (docs/research/2026-12-01-sheet-scan-spike.md): 63 % pitch and 53 % length accuracy, 27 of 42 notes to fix per page; tapping the top suggestion did not help (63 % → 63 %). Typing in the editor, or recording the song on the recorder, is less work. oemer (236 MB, no result), homr (AGPL) and the research models (no browser build) were ruled out. Revisit when a second spike reaches 90 % pitch accuracy on clear single-staff photos (ideas: bar-sum rhythm, camera that waits for a sharp level staff). Code kept on branch `spike/sheet-scan`. The photos are copyrighted and never enter the repo.

**Evidence toward the revisit condition (2026-12-01, not yet measured as a spike).** A plain staff-line scanner (numpy, ~60 lines, kept only in the session scratchpad) read pitches note for note on photos taken flat and straight from above: Premiärlåten line 2 (16/16 heads) and the Super Trouper chorus (all detected heads agreed with the sheet). Method: per column, the 5 thin dark rows are the staff lines; a dark run 0.6–1.4 × line spacing is a head; the step is round((bottom line − head) / (spacing / 2)). It misses hollow heads (halves, wholes) and ledger notes, and fails on angled or curved pages and on low-resolution screenshots, where it mixes staves. Two of three angled photos gave wrong songs. The parent approved the songs read from flat photos (Genom eld och vatten, Anthem). A second spike should start from this method, require a flat photo, and add hollow-head and rhythm detection.

**Survey of products and research (2026-12-01, docs/research/2026-12-01-sheet-scan-survey.md).** The second spike should copy the stave-aware pipeline of Liu et al. 2023 (staff detector, symbol detector, pitch from head position against the lines, note-type classifier). On 600 real phone-photo lines it reads 99.2 % of pitches and 96.9 % of types, trained on DeepScoresV2 with no photos. Rejected, with the reason: end-to-end CRNN trained on synthetic staves (44 % pitch on real photos unless a few hundred real lines are added), cloud APIs and vision LLMs (upload of copyrighted sheets with children's names, a key server, and 23–84 % notation error on clean images), Zeus weights (CC BY-SA / BY-NC-SA), LEGATO and SMT (430 MB–1.9 GB or piano only). No browser OMR exists, so phone latency is unmeasured.

## Easy version (2026-12-01, parked the same day, see above)

- **The fold is built on the played song** (after key shift and instrument fit), in Practice and Play along, and only on Easy. Why: folding is by duration and beat, which a shift does not change, and the lanes, staff, legend and detector must all see the same notes. Switching level rebuilds the screen. A drill is never folded.
- **The threshold uses `LEVELS.easy.tempo` (0.7), not the tempo slider.** Why: the notes must not change when a child nudges the tempo. Cost: at a faster slider setting some notes under 0.25 s at that speed stay.
- **No tie merge.** The song model has no ties, so equal neighbouring pitches always stay separate notes. A fold only lengthens the note before it. A fold across a rest does not lengthen it, so a rest is never filled.
- **An Easy run with folded notes writes no per-note stats.** Why: `addRunStats` is keyed by note index of the stored song, and fewer notes would misalign it. Mapping kept notes back to their indices costs a new field for a gain that Medium and Hard runs already supply. Cost: Easy runs on a folded song add no weakness evidence. Result, stars, mastery and leaderboard are stored as for any Easy run.
- **Folded notes are never shown and never count as missed.** The Easy song simply has fewer notes. Measured: The British Grenadiers folds 38 of 158 (equal-pitch pairs are not created) (see `tests/loop/easyVersion.loop.test.ts`, which prints the count for every library song and plays the Easy version to 3 stars).

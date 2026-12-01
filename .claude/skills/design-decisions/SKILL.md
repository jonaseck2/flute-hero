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

## Rejected: sheet scanning (2026-12-01)

A local scanner for photos of school sheets was measured on 19 songs from the family's photos (docs/research/2026-12-01-sheet-scan-spike.md): 63 % pitch and 53 % length accuracy, 27 of 42 notes to fix per page; tapping the top suggestion did not help (63 % → 63 %). Typing in the editor, or recording the song on the recorder, is less work. oemer (236 MB, no result), homr (AGPL) and the research models (no browser build) were ruled out. Revisit when a second spike reaches 90 % pitch accuracy on clear single-staff photos (ideas: bar-sum rhythm, camera that waits for a sharp level staff). Code kept on branch `spike/sheet-scan`. The photos are copyrighted and never enter the repo.

## Easy version (2026-12-01)

- **The fold is built on the played song** (after key shift and instrument fit), in Practice and Play along, and only on Easy. Why: folding is by duration and beat, which a shift does not change, and the lanes, staff, legend and detector must all see the same notes. Switching level rebuilds the screen. A drill is never folded.
- **The threshold uses `LEVELS.easy.tempo` (0.7), not the tempo slider.** Why: the notes must not change when a child nudges the tempo. Cost: at a faster slider setting some notes under 0.25 s at that speed stay.
- **No tie merge.** The song model has no ties, so equal neighbouring pitches always stay separate notes. A fold only lengthens the note before it. A fold across a rest does not lengthen it, so a rest is never filled.
- **An Easy run with folded notes writes no per-note stats.** Why: `addRunStats` is keyed by note index of the stored song, and fewer notes would misalign it. Mapping kept notes back to their indices costs a new field for a gain that Medium and Hard runs already supply. Cost: Easy runs on a folded song add no weakness evidence. Result, stars, mastery and leaderboard are stored as for any Easy run.
- **Folded notes are never shown and never count as missed.** The Easy song simply has fewer notes. Measured: The British Grenadiers folds 38 of 158 (equal-pitch pairs are not created) (see `tests/loop/easyVersion.loop.test.ts`, which prints the count for every library song and plays the Easy version to 3 stars).

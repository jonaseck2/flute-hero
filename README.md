# Flute Hero

Flute Hero is a practice game for the soprano, alto and tenor recorder, and for piano with one finger. Notes fall down the screen. The phone listens through the microphone and shows the expected note beside the note the child played.

Feedback never shames. A wrong note shows what was played. In Practice the song waits for the right note.

## How to play

- **Song screen.** The screen shows only level, Practice / Play along, Listen and Start above the lanes, so the lanes and Start fit a phone screen without scrolling. Everything else (players, Second part, tempo, key, Follow me, March click, Phrase by phrase, Share, Concert, goal chart) is in the ⋯ sheet. The recorder (soprano, alto, tenor) is an app setting in Settings; a chip beside the title names it when it is not soprano. The song list shows one row per song with the share icon and the goal star; Quick drill is the first row when there is a weak spot to drill.
- **Levels.** Easy, Medium and Hard form a learning ladder. Easy plays at 70 % tempo with a wide timing window. Medium plays at 85 %. Hard plays at 100 % with the tightest window. The game remembers the level per song. On Easy, songs with flourishes leave out quick ornament notes (neighbour, passing and run notes); a song gets this Easy version only when it still scores as the same tune (the "Easy version" chip). A separate page, `/flute-hero/name-that-tune.html`, plays short pieces of the original, Easy and a heavier version and asks the listener to name the tune; its answers set the score threshold.
- **Practice.** The song waits for the child. Each note stays until the child plays it.
- **Play along.** The song runs at tempo. Both modes end with a star score. With "Follow me" (in the song's ⋯ sheet, on by default) the song follows the player's speed between 50 and 150 % and starts at the speed of the last run on that song. With Follow me on, timing grades measure how steady the playing is. Drums and the march click switch it off.
- **Judgements.** Each note gets Perfect, Great, Good or Close. There is no failing grade. A wrong note shows what was played.
- **Score and combo.** Points and a combo multiplier show during the run.
- **Leaderboard.** The end screen lists the child's five best runs for that song and level. A run counts when it is played at the level's tempo or faster. A slower run shows a note instead.
- **Mastery.** Each song shows a mastery bar with the letter of the best level and a percentage. Mastery never drops. When a run is good enough, the end screen offers "Ready for Medium?" or the next level.
- **Practice the hardest bars.** The end screen links to a loop of the hardest bars. The loop repeats until the child plays it right two times in a row, then offers to play the whole song.
- **Staff.** A scrolling staff shows the notes in the same area as the falling blocks. The "Notes" chip hides and shows it (on Hard it hides the blocks). On Easy the staff is dim, on Medium it matches the blocks, on Hard it leads. Settings holds the default.
- **Fingering legend.** On Easy, the baroque fingering for the next note shows beside its name. On Medium and Hard, hold a finger on "Next" for 0.5 seconds. The legend then shows for 3 seconds.
- **Weekly goal.** The song list shows "N of M days" as a ring. The default goal is 10 minutes a day on 5 days. Settings changes minutes (5, 10, 15, 20) and days (1 to 7). A finished week shows "Weekly goal done".
- **Settings and themes.** The gear icon on the song list opens Settings: goal, colour theme and the staff default. Themes beyond the default unlock by a 1-in-4 draw after a Play along run on a day that reached the goal. At most one theme unlocks per week.
- **Piano.** Choose Piano under Instrument in Settings. A short setup asks for four keys, measures how far out of tune the piano is, and says when the hand is in the wrong octave. During a song a keyboard under the lanes lights the next key. One key at a time: no chords, no pedal. Tone feedback, the tuner, the Path, drills, Play together, Second part, Concert and Fife & drum are for recorders and are hidden. Stars and scores are shared with the recorder. Feature toggle: "Piano".
- **Tone feedback.** A note played clean gets a thin gold ring in its lane. The end screen shows "Tone: N % clean" and, when one problem affects at least 15 % of the notes, one calm tip: "Notes ran a little sharp — try a bit less air.", "Notes ran a little flat — try a little more air.", "Keep the air steady through long notes.", "Some notes sounded airy — cover the holes fully.", "Start notes with a soft 'tu'." or "A squeak or two — blow a little softer." The cut-offs come from synthetic audio and need retuning on real recorder recordings.
- **Drills.** After a few runs of a song, the end screen can offer "30 s drill · …" for the weakest spot: a transition between two notes, a long tone or a rhythm. A transition drill loops the pair and speeds up 10 % after each clean unit. The drill ends with "Nice — try the song again?".
- **Air needle.** The long-tone drill opens a gauge. Hold the note on one breath and keep the needle in the green. The gauge says "A little less air", "A little more air" or "Steady — hold it", with a progress bar in seconds.
- **Path.** Settings picks how the home screen works: "Follow the path", "Explore from what I can play" or "Just play songs". A new install asks once, on a welcome screen with "Skip". The Path is 13 stations, from B A G to syncopation, each with one new skill, its songs, two generated exercises and one review song. "You are here" marks the first station without a stamp. A run at Medium or Hard with 2 stars or more credits the skills the song needs. Skills are also mastered by play: 85 % hits over the last 20 notes, at least 8 notes, on 2 days. A finished station gets a stamp, and the end screen says so. Nothing is locked. A station ahead opens with "Ahead of your path — try it anyway". The first Path launch credits the runs already stored. A "Songs" tab shows the plain list.
- **Explorer.** For a player who knows songs by ear. The "Explore" screen offers a 3-minute placement check in 4 steps (range sweep, echo ladder, a tune you know, a sight-read), each with "Skip". It then shows 3 challenge cards for the gaps: a drill, a song that uses the skill and "Not now".
- **Ear mode.** The phone plays a short phrase and the player plays it back. Lanes and staff stay hidden. Pitch order counts, timing does not. The ladder has 8 rungs and moves up after a hit and down after a miss. "Listen again" replays without a miss.
- **Persona and switch.** The choice is stored per phone (no profiles). Settings changes it. The "Path and Explorer" toggle off removes the welcome, the tabs, the stamps and the evidence. The skill evidence follows soprano fingering and pauses on alto and tenor.
- **Feature toggles.** Settings lists each feature with a checkbox: Note staff, Fingering chart, Tone feedback, Practice drills, Weekly goal, Colour themes and Top scores. Switching Tone feedback off removes the rings, the tone line and the tip. Switching Practice drills off removes the drill offer. Six more toggles cover this release: Song entry, Goals, Phrases, Transpose, March drills and Concert. A feature switched off renders nothing.
- **Instruments.** Settings and the song screen both pick soprano, alto (F) or tenor. The pick is stored once and applies to every song. The game fits each song into the instrument's written range, shifting by an octave (alto also by a fifth) when that puts fewer notes out of range. A "Transposed" chip on the song screen shows the shift, and the fingering legend follows the instrument's table. Written ranges: soprano 60–86, alto 65–91, tenor 60–86 (MIDI). The "Instruments" feature toggle off returns the soprano behaviour and removes both pickers.
- **Enter a song.** "New song" on the song list opens a note editor. Tap a length, then the keys. Rest, dot, tie, undo and delete are on the same screen, and Listen plays the song. Set the title, tempo, time signature and pickup, then Save. The song is stored on the phone only. Edit it later with its pencil on the list.
- **Import a song.** "Import file" in the editor reads a MIDI file, a MusicXML file or a compressed MusicXML (`.mxl`). A file with several lines shows a picker. A chord keeps its top line. Notes outside 60–86 move by octaves. Songs from MuseScore or a school sheet work the same way, so copyrighted songs stay on the family's phones.
- **Scan a sheet.** "Photo of a sheet" in the same import sheet reads a photo of a printed recorder sheet on the phone: a staff detector and a sequence model (ONNX, `onnxruntime-web`) read each staff into notes. Each staff found is a toggle, so a lyric line read as a staff can be dropped; then the editor fixes any wrong note. The photo never leaves the phone. On first use the app downloads two models, 8.2 MB: `staff.onnx` (YOLOX-Nano staff detector, 3.7 MB) and `seq.onnx` (CRNN that reads a staff strip, int8, 4.4 MB). `scripts/fetch-models.sh` takes them from GitHub release `sheet-scan-models-v2`; training code is in `scan-train/`, the study in `docs/research/2026-12-01-sheet-scan-spike-2.md`. Feature toggle: "Scan a sheet".
- **Goal songs.** The star on a song row pins it as a goal (up to 3). A pinned song shows a five-dot ladder: first phrase, all phrases, then 3 stars on Easy, Medium and Hard. A step never goes back. The list shows a "Next goal step" line, and a weekly chart shows the best mastery of each of the last 8 weeks.
- **Phrases.** "Phrases" on a song row splits the song into 2–4 bar phrases. Tap one to loop it. After two passes in a row with every note right on the first try, the phrase is marked Learned.
- **Transpose.** The song's ⋯ sheet has a Key row with up, down and Best key. Best key picks the shift that puts every note in the instrument's range, with the fewest sharps and flats. A song that already fits stays as written. The shift is stored per song and applies to Listen, drills, the concert and sharing. Progress is shared across keys.
- **March drills.** Songs tagged as marches get dotted-rhythm and crisp-sixteenth drills. In Play along a "March click" toggle plays a quiet click on the beat. The click sits 18 dB below the Listen tone, because louder clicks shifted note onsets in measurements. The song list has a "Quick drill" link that picks across songs, goal songs first. The detector misses sixteenths above 120 bpm, so those drills stay off.
- **Fife & drum.** Settings has a "Fife & drum" toggle (default off). In Play along, field drums play through the phone speaker and grow with the combo: one tap at ×1, a march at ×2, a roll into each phrase at ×3, a second snare and bass drum at ×4. A miss steps the drums down one tier. The tier is read at each bar, and the tempo is fixed when the run starts. A volume slider is capped at 0.125 of full scale, the level where the gap test finds no missed or extra notes at -10 dB. The detector ignores 30 ms after each drum hit. "Use headphones" turns that masking off, because the drums do not reach the microphone. Practice plays one soft rim click per resolved note.
- **Concert.** "Concert" on the song screen records a run through the microphone while the screen shows the bar and the next note, large. The end view links to playback with the lanes. Each song keeps 5 recordings, the phone keeps 100 MB in total, and one recording is at most 6 minutes. Share opens the phone's share sheet, or downloads the file when there is none. Recordings stay on the phone otherwise.
- **Record a song.** Open the record screen and play the song once. The game detects the notes and saves them as a new song. If the recording sounds like a library song, the game asks "Sounds like X — use the standard version?".
- **Play together.** In the song's ⋯ sheet, pick Solo, Take turns, Team or Duet, and add players (initial, colour, recorder) in the players sheet. Take turns: 2 to 6 players alternate phrases, with a count-in before each handover, and each player gets their own column, grades and stars. Team: everyone plays the melody at once for one team score; notes an octave apart count. Duet: 2 to 4 players each play their own part (melody, a third below, a sixth below, a fifth above) at the same time, each with their own stars. No screen compares players. Only player 1's Take-turns phrases write practice stats; guests write nothing to the phone owner's data.
- **Second part.** "Second part" under the modes plays the melody from the phone while you play the second voice from the lanes. Headphones are the default. The phone speaker is offered at a quiet level (the melody at −20 dB is the loudest level the gap test passes), and the melody is never scored as you. "Learn by ear" adds four steps: H1 hear both parts, H2 hold a note under the melody, H3 parallel thirds with only each phrase's first note shown, H4 free harmony with no lanes. In free harmony a third, sixth, fifth or octave against the melody, or a chord tone, scores; a clash is never marked wrong.
- **Key picker.** The Key row in the ⋯ sheet opens to list every playable key with its range and how many notes need the half-closed thumb hole. The key you tap is the shift you get.
- **Share a song.** Tap the share icon on a song row. The phone opens its share sheet, or copies the link if it has none. The other phone opens the link and imports the song.

The library holds 37 public-domain songs. Five more came with the Path (Au clair de la lune, Amazing Grace, Oh! Susanna, Swing Low, Sweet Chariot and Joy to the World), each with its source in `LIBRARY_SOURCES`. The eight added on 2026-12-01 are York Fusiliers, Road to Boston, Success to the Campaign, Morelli's Lesson, The General Toast (To Arms), God Save the King, La Marseillaise and The British Grenadiers. Each has a source entry (URL, edition, page, date) in `LIBRARY_SOURCES` in `src/library/songs.ts`, from fife books of 1779 to 1820 and the 1792 Marseillaise. Copyrighted school songs are recorded by the family and are never committed to this repository.

## Install, offline and tuner

- **Install on Android.** Open the live site in Chrome, browse the song list once, then use the menu entry "Install app" or the Settings button "Install app". The icon opens the game full screen.
- **Offline.** After the first visit a service worker holds the app, the songs and the font. The game starts in flight mode. A new version shows an "Update available" toast. The page reloads only after a tap on Reload.
- **Tuner.** Settings links to the tuner, beside "Mic check". Start opens the microphone. The screen shows the written note, the cents, the sounding Hz and a steadiness meter. The needle is green within 10 cents. Arrows pick a note and "Play note" sounds it for 2 s. The microphone pauses while it plays. Measured on synthesised notes: max error 0.32 cents.
- **Toggles.** The Settings features `tuner` ("Tuner") and `install` ("Install button") each remove their part when off.

## Live site

`https://jonaseck2.github.io/flute-hero/`

The site goes live after a parent makes the repository public, or confirms a paid GitHub plan and sets Pages source to GitHub Actions.

The page `pitch-test.html` shows the detected note live. Use it to check a phone microphone.

## Development

1. Install Node 22.
2. Run `npm install`.
3. Run `npx playwright install chromium`.
4. Run `npm run dev` to start the dev server.
5. Run `npm run gate` before each commit. It runs typecheck, unit tests, build and e2e tests.

## Project layout

- `src/audio/` microphone, YIN pitch detection, note tracker, synth.
- `src/game/` practice mode, play-along mode, scoring, feedback.
- `src/i18n/` English text.
- `src/library/` the 32 built-in songs and their sources.
- `src/entry/` note editor model, MIDI, MusicXML and ZIP import.
- `src/scan2/` sheet scanner (staff finding, strips, CRNN decoding, browser runtime, tokens to a song); `scan-train/` its training code (Python, GPU).
- `src/concert/` concert storage (IndexedDB), pruning, sharing.
- `src/match/` matches played notes to song notes.
- `src/record/` segments and quantizes a recording into a song.
- `src/share/` encodes and decodes share links.
- `src/song/` song types, notation, note names, key signatures.
- `src/storage/` local storage of songs and results.
- `src/ui/` screens, lanes, router and styles.

## Workflow

This repository was forked from a Claude Code starter template. The workflow (spec, plan, worktree, close-out) is described in `CLAUDE.md` and `.claude/`. Plans live in `docs/plans/`.

## License

MIT — see [LICENSE](LICENSE). The song library holds public-domain melodies only.

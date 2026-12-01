# Flute Hero

Flute Hero is a practice game for the soprano, alto and tenor recorder. Notes fall down the screen. The phone listens through the microphone and shows the expected note beside the note the child played.

Feedback never shames. A wrong note shows what was played. In Practice the song waits for the right note.

## How to play

- **Levels.** Easy, Medium and Hard form a learning ladder. Easy plays at 70 % tempo with a wide timing window. Medium plays at 85 %. Hard plays at 100 % with the tightest window. The game remembers the level per song.
- **Practice.** The song waits for the child. Each note stays until the child plays it.
- **Play along.** The song runs at tempo. Both modes end with a star score.
- **Judgements.** Each note gets Perfect, Great, Good or Close. There is no failing grade. A wrong note shows what was played.
- **Score and combo.** Points and a combo multiplier show during the run.
- **Leaderboard.** The end screen lists the child's five best runs for that song and level. A run counts when it is played at the level's tempo or faster. A slower run shows a note instead.
- **Mastery.** Each song shows a mastery bar with the letter of the best level and a percentage. Mastery never drops. When a run is good enough, the end screen offers "Ready for Medium?" or the next level.
- **Practice the hardest bars.** The end screen links to a loop of the hardest bars. The loop repeats until the child plays it right two times in a row, then offers to play the whole song.
- **Staff.** A scrolling staff shows the notes in the same area as the falling blocks. The "Notes" chip hides and shows it (on Hard it hides the blocks). On Easy the staff is dim, on Medium it matches the blocks, on Hard it leads. Settings holds the default.
- **Fingering legend.** On Easy, the baroque fingering for the next note shows beside its name. On Medium and Hard, hold a finger on "Next" for 0.5 seconds. The legend then shows for 3 seconds.
- **Weekly goal.** The song list shows "N of M days" as a ring. The default goal is 10 minutes a day on 5 days. Settings changes minutes (5, 10, 15, 20) and days (1 to 7). A finished week shows "Weekly goal done".
- **Settings and themes.** The gear icon on the song list opens Settings: goal, colour theme and the staff default. Themes beyond the default unlock by a 1-in-4 draw after a Play along run on a day that reached the goal. At most one theme unlocks per week.
- **Tone feedback.** A note played clean gets a thin gold ring in its lane. The end screen shows "Tone: N % clean" and, when one problem affects at least 15 % of the notes, one calm tip: "Notes ran a little sharp — try a bit less air.", "Notes ran a little flat — try a little more air.", "Keep the air steady through long notes.", "Some notes sounded airy — cover the holes fully.", "Start notes with a soft 'tu'." or "A squeak or two — blow a little softer." The cut-offs come from synthetic audio and need retuning on real recorder recordings.
- **Drills.** After a few runs of a song, the end screen can offer "30 s drill · …" for the weakest spot: a transition between two notes, a long tone or a rhythm. A transition drill loops the pair and speeds up 10 % after each clean unit. The drill ends with "Nice — try the song again?".
- **Air needle.** The long-tone drill opens a gauge. Hold the note on one breath and keep the needle in the green. The gauge says "A little less air", "A little more air" or "Steady — hold it", with a progress bar in seconds.
- **Feature toggles.** Settings lists each feature with a checkbox: Note staff, Fingering chart, Tone feedback, Practice drills, Weekly goal, Colour themes and Top scores. Switching Tone feedback off removes the rings, the tone line and the tip. Switching Practice drills off removes the drill offer.
- **Instruments.** Settings and the song screen both pick soprano, alto (F) or tenor. The pick is stored once and applies to every song. The game fits each song into the instrument's written range, shifting by an octave (alto also by a fifth) when that puts fewer notes out of range. A "Transposed" chip on the song screen shows the shift, and the fingering legend follows the instrument's table. Written ranges: soprano 60–86, alto 65–91, tenor 60–86 (MIDI). The "Instruments" feature toggle off returns the soprano behaviour and removes both pickers.
- **Record a song.** Open the record screen and play the song once. The game detects the notes and saves them as a new song. If the recording sounds like a library song, the game asks "Sounds like X — use the standard version?".
- **Share a song.** Tap the share icon on a song row. The phone opens its share sheet, or copies the link if it has none. The other phone opens the link and imports the song.

The library holds 24 public-domain songs. Copyrighted school songs are recorded by the family and are never committed to this repository.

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
- `src/library/` the 24 built-in songs.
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

# Flute Hero

Flute Hero is a Swedish practice game for the soprano recorder. Notes fall down the screen. The phone listens through the microphone and shows the expected note beside the note the child played.

Feedback never shames. A wrong note shows what was played and moves on.

## How to play

- **Practice.** The song waits for the child. Each note stays until the child plays it.
- **Play along.** The song runs at tempo. The end screen shows stars.
- **Record a song.** Open the record screen and play the song once. The game detects the notes and saves them as a new song.
- **Share a song.** Open a song and copy its link. The other phone opens the link and imports the song.

The library holds 24 public-domain songs. Copyrighted school songs are recorded by the family and are never committed to this repository.

## Live site

`https://jonaseck2.github.io/flute-hero/`

The site goes live after a parent makes the repository public, or confirms a paid GitHub plan and sets Pages source to GitHub Actions.

The page `pitch-test.html` shows the detected note live. Use it to check a phone microphone.

## Development

1. Run `npm install`.
2. Run `npx playwright install chromium`.
3. Run `npm run dev` to start the dev server.
4. Run `npm run gate` before each commit. It runs typecheck, unit tests, build and e2e tests.

## Project layout

- `src/audio/` microphone, YIN pitch detection, note tracker, synth.
- `src/game/` practice mode, play-along mode, scoring, feedback.
- `src/i18n/` Swedish text.
- `src/library/` the 24 built-in songs.
- `src/match/` matches played notes to song notes.
- `src/record/` segments and quantizes a recording into a song.
- `src/share/` encodes and decodes share links.
- `src/song/` song types, notation, note names, key signatures.
- `src/storage/` local storage of songs and results.
- `src/ui/` screens, lanes, router and styles.

## Workflow

This repository was forked from a Claude Code starter template. The workflow (spec, plan, worktree, close-out) is described in `CLAUDE.md` and `.claude/`. Plans live in `docs/plans/`.

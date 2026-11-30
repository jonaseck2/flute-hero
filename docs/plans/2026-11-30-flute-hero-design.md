# Flute Hero — design

Date: 2026-11-30. Status: approved 2026-11-30. Builder check done 2026-11-30.

## Intent

A browser game in the style of falling-note games, for practising the recorder at home. The
microphone listens while you play. The screen shows the note the song expects next to the note you
played. The players are two children, aged 11 and 13, who have played the recorder for about two years,
and their parent. The look and the wording suit that age: polished and matter-of-fact, not childish
(decided 2026-11-30).

The children already know a fixed set of songs. A built-in library of songs they do not recognise
would not motivate them. For this reason, **recording your own song** is the main way songs enter
the game. The built-in public-domain library is secondary. It is used to recognise a recording and
offer a clean standard version of it.

Feedback is always encouraging. The game never shows a red "miss", a buzzer or a lower score than
last time.

## Goals

1. Play a song: notes fall in lanes toward a hit line, the microphone detects the pitch, and the
   screen shows expected versus played.
2. Record a song by playing it. The game detects the notes, estimates the tempo, snaps the rhythm to
   a grid and saves the song.
3. Recognise a recording as a public-domain tune from a built-in library, and offer the standard
   version.
4. Share a song as a link that opens on another device with no server.
5. Run as a static site on GitHub Pages, in Chrome on the children's own Android phones.

## Non-goals (v1)

- Fingering diagrams. The players already know their fingerings. (Revisited 2026-11-30: a fingering legend on Easy is planned after v1; see ROADMAP.)
- A note-by-note editor for recordings. A bad recording is re-recorded, not edited.
- Accounts, a server or cloud sync. Data stays in one browser on one device.
- Alto, tenor or bass recorders. v1 targets the soprano (descant) recorder.
- Player profiles. Each child plays on their own phone, so one browser holds one player's songs and
  progress (decided 2026-11-30).
- Polyphony or several players playing at the same time.

## Anti-goals

The game fails, even if it works technically, if:

- a child feels judged: red crosses, fail sounds, "game over", or a score shown as lower than the
  last one;
- a correctly played note is marked wrong. False negatives are worse than false positives, so every
  detection tolerance leans toward the player;
- it only works with copyrighted songs, or copies the look of an existing game.

## Constraints

- **Static hosting:** GitHub Pages, so no backend. The microphone needs HTTPS or localhost, and
  Pages gives HTTPS.
- **Soprano recorder octave:** the soprano sounds one octave above written pitch. The game stores and
  shows **written** pitch and converts with `written = sounding − 12`.
- **Written range:** C4 (MIDI 60) to D6 (MIDI 86), including sharps and flats.
- **Target device:** Chrome on Android phones, one phone per child (decided 2026-11-30). The layout
  is designed for portrait first, at 360 px width, and also works in landscape and on a laptop.
- **Hands are busy:** the player holds the recorder with both hands. The screen must not sleep during
  a song (Screen Wake Lock API). Every action during a song is optional, and Practice and Play along
  continue without a tap.
- **Browser audio rules:** an `AudioContext` and `getUserMedia` must start from a user gesture.
- **Spike device:** the YIN spike ran on a Mac (confirmed 2026-11-30). Android phone microphones apply their own
  processing, so the first plan task repeats the spike on a child's phone before the rest is built.
- **Song copyright:** the built-in library holds only traditional or public-domain melodies.

## Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | Plain HTML + JavaScript, no build step | Smallest setup. Weaker structure for the quantiser, matcher, share encoder and game loop. | Rejected |
| B | Vite + TypeScript + Vitest, deployed to GitHub Pages by a GitHub Action | One build step. Types and fast unit tests for the logic that is hard to check by hand. | **Chosen** |
| C | B plus the CREPE machine-learning pitch model | Better pitch detection on noisy instruments. About 20 MB to download. | **Rejected after a spike** |

**Spike result for C (2026-11-30):** a throwaway page ran YIN live on a real soprano recorder. YIN
detected a pitch in 95–100% of sounding frames, including on half notes. The settings that produced
this result were: buffer 2048 samples, YIN threshold 0.12, search range 400–2600 Hz, an RMS gate at
−45 dBFS, and `echoCancellation`, `noiseSuppression` and `autoGainControl` all set to `false`. Revisit
C only if detection on a different device falls below 90% of sounding frames.

## Design

### Song model

```ts
type Note  = { midi: number; beat: number; beats: number };  // written pitch, start, length, in beats
type Song  = { id: string; title: string; bpm: number; notes: Note[];
               source: 'recorded' | 'library'; libraryId?: string; createdAt: number };
```

Beats are quarter notes. A `Song` also stores a time signature (`[2|3|4|6, 4|8]`) for bar lines, a
`pickupBeats` count for an upbeat, and a key signature (−1 to +2 accidentals). The children's songs
use 2/4, 3/4, 4/4 and 6/8, many start on an upbeat, and the keys are G major, C major and F major /
D minor. The key signature decides whether a black-key lane reads F♯ or G♭, and whether it reads
A♯ or B♭ (Kling Klang uses B♭).

**Quantiser grid (my call):** the sheets include sixteenth notes (Vår tupp är död) and triplets
(Blockflöjtsfest!). An eighth-note grid would distort both. The quantiser therefore picks per beat
between a sixteenth-note grid and an eighth-note-triplet grid, whichever fits the onsets with the
smaller error.

### Pitch detection

YIN runs on every animation frame with the spike settings above. One pure module turns a
`Float32Array` into `{ freq, clarity } | null`. A second module converts the frequency into a
written MIDI note plus a cents offset. A note counts as **played** when the same MIDI note holds for
at least 80 ms. A short hold filter stops single-frame flips from counting.

**Repeated notes (my call):** a tongued repeat of the same note may never fall below the −45 dBFS
gate. An onset detector therefore also starts a new note when the RMS level drops at least 6 dB below
its running peak and then rises again within 150 ms. Recording uses this to split repeated notes.
Practice mode uses it to require a fresh attack for the second of two equal notes. Synthetic tests
cover this case, and real recordings (see Verification) confirm it.

### Play screen

- One lane per distinct note in the song, ordered by pitch, with note names at the bottom (*my call*:
  showing only the notes the song uses keeps lanes wide on a phone).
- **Two modes (my call):**
  - **Practice:** the song waits at each note until it is played. There is no time pressure. This is
    the default.
  - **Play along:** the song scrolls at tempo. A tempo slider runs from 50% to 120%. The timing window
    is ±250 ms.
- **Feedback:** the lane of the note you play lights up in its own colour. A note in the wrong lane
  shows a soft marker in that lane and an arrow hint toward the target, for example "a bit higher ↑".
  A detection exactly 12 semitones above the target is a squeak, and the hint says "softer breath".
  A missed note fades out in neutral grey, never red.
- **Listen first:** a button plays the song through a simple synthesised tone so the player can hear
  it. The microphone is off during playback, so the game does not detect its own sound.
- **End screen:** 1–3 stars, the longest streak, and an improvement note only when the result went
  up ("4 more notes than last time!"). A lower result shows only the encouragement and the stars.
- **Scoring (my call):** the score is the share of notes played right **on the first try**. In
  Practice, a first try is the first note detected while the song waits. In Play along, it is a
  correct note inside the timing window. Stars: 1 star for finishing, 2 stars at ≥ 70%, 3 stars at
  ≥ 90%. Progress stores the best result and the last result per song and mode. "Last time" compares
  with the last result.

### Recording

1. Press **Record**. An optional count-in of 4 metronome clicks plays at a chosen tempo.
2. Play the song. The pitch track is split into notes on a pitch change or silence. A note shorter than
   80 ms is dropped.
3. **Tempo estimate:** the game tests candidate tempos from 50 to 160 BPM and picks the one with the
   smallest total quantisation error of the note onsets, preferring simpler grids. If a count-in was
   used, its tempo is the starting estimate.
4. **Quantise:** each onset and length snaps to the quantiser grid (see Song model). The result is previewed as
   lanes, with Listen, a tempo slider, a title field, **Save** and **Record again**.
5. **Recognise:** the melody is compared with the built-in library (see below). On a match, the game
   asks "Sounds like *Twinkle Twinkle* — use the standard version?" A yes stores the library version,
   transposed to the key the player used. A no keeps the recording.

### Song recognition

The library holds traditional or public-domain melodies in a TypeScript data file. Its core is the
public-domain songs from the children's own sheet music (photographed 2026-11-30), transcribed from
those sheets so the keys and versions match what they play:

| In the library (public domain) | Source on the sheet |
|---|---|
| Jingle Bells | J. S. Pierpont, 1857 |
| Nu tändas tusen juleljus | Emmy Köhler (died 1925) |
| Vår tupp är död | Traditional |
| Uti gröna lunden | Traditional, Sweden |
| Ulv, räv och hare | French medieval ballad |
| Vinden går i träden | Traditional, Brittany |
| Nu grönskar det | J. S. Bach |
| Skye Boat Song | Traditional |
| French Branle | Traditional, France |
| 300-årig koral | Traditional, Sweden, 1693 |
| Farandole | Traditional, Gascony |
| Trä på nålen | Traditional (farandole) |
| Det stod en jungfru | Traditional, Venjan |
| Den blomstertid nu kommer | Swedish hymn, 1697 |
| Polonäs "Evighetspolskan" | Traditional, Västergötland |
| Kling Klang | Traditional |
| Fairy Dance | Nathaniel Gow, 1802 |
| Långdans från Skåne | Traditional, Skåne (confirmed public domain by the parent, 2026-11-30) |
| Vysjnij Volotjok | Russian folk melody (confirmed public domain by the parent, 2026-11-30) |

**Not in the library (copyrighted or unknown author), recorded by the family instead:** Genom eld och
vatten (Eriksson/Jadelius), Jag gör så att blommorna blommar (Riedel, 1971), Blockflöjtsfest! (Maria
Larsson, 2023), Skye Dance (arrangement by Ronnie Larsson), Premiärlåten, Johanna, Ettan, Svärdsdans,
Mörker på jorden, Pavane, ABC-låten, Emma. A recording stays in the family's own browser. A share link sends it to
one person and publishes nothing. The builder adds 10–15 more well-known Swedish traditional
children's songs and carols to fill the library. The matcher
compares **interval sequences** (semitone steps between consecutive notes), so the key does not
matter. Duration ratios carry a lower weight. A local alignment (Smith-Waterman) allows a recording
that starts mid-song, plays only part of the song or contains a wrong note. A match needs a score
above a threshold tuned in tests. Below the threshold, the game offers no suggestion.

### Storage

One browser is one player. `localStorage` key `flute-hero.v1` holds `{ songs: Song[], progress }`, where progress keeps the
best result, the last result and a play count per song and mode (see Scoring). Every read and write is wrapped in `try/catch`. If storage is unavailable, the
game still runs and shows "songs will not be saved in this browser". A cookie was rejected: it is
limited to 4 KB and is sent with every page request.

### Sharing

Sharing is also how a song moves between the children's phones: a song recorded on one phone reaches
the other phone as a link.

**Share** encodes the song as compact binary (title, bpm, and per note: pitch, start delta, length),
then base64url, into the URL fragment: `…/#song=<data>`. The browser never sends the fragment to the
server. Opening such a link shows the song and **Save to my songs**. A 60-note song gives a link of
about 250 characters.

### Language and note names (my call, from the sheets)

Superseded 2026-11-30: the parent chose English for the UI; strings live in src/i18n/en.ts.

The interface is in Swedish. Lane labels use the letters the children wrote on their sheets: C D E
F G A **B** (B, not H). Sharps show as F♯ and G♯ in the lanes, and as "Fiss" and "Giss" in hints,
because the teacher's notes use those names. All strings live in one file, so English can be added
later.

### Technology

- Vite, TypeScript (strict), Vitest. Canvas 2D for the lanes and plain DOM for menus. No UI framework
  (*my call*: the screens are few and simple).
- Web Audio `AnalyserNode` for input and `OscillatorNode` for Listen and metronome.
- GitHub Actions: the gate runs `npm ci && npm run typecheck && npm test && npm run build`, and a
  deploy job publishes `dist/` to GitHub Pages from `main`.
- The visual style is original. It must be readable from a music stand about 60 cm away, high-contrast,
  and usable on a 360 px wide phone in portrait.
- **Hosting prerequisite:** the repository `jonaseck2/flute-hero` is private. GitHub Pages on a private
  repository needs a paid GitHub plan. Making the repository public, or a paid plan, is a step for the
  parent before the first deploy.

### Verification

- **Unit:** YIN on synthesised tones (a sine plus harmonics plus noise) across C5–D7 sounding, within
  ±10 cents. Note segmentation on synthetic pitch tracks. The quantiser on known rhythms with ±40 ms
  jitter recovers the exact grid. The matcher recognises each library song after transposition, a
  wrong note and a cut start, and rejects a random melody. Share encode and decode round-trip
  unchanged.
- **Real device:** the first task deploys the pitch test page to GitHub Pages and runs it on a
  child's Android phone. Pass: a pitch is detected in at least 90% of sounding frames. Below that,
  approach C is reconsidered before more is built.
- **Real recordings:** the parent records each child playing 2–3 songs on the phone. These files
  become test fixtures for note splitting and song recognition.
- **End-to-end:** Playwright runs Chromium with `--use-fake-device-for-media-stream
  --use-file-for-fake-audio-capture=<wav>`, where the WAV is a synthesised recorder melody. The test
  checks that (1) Practice mode completes the song with 3 stars, and (2) recording that WAV produces
  a song the matcher recognises.

## Left to the builder

The visual theme and colours, the exact matcher weights and threshold, the binary share format, the
extra library songs beyond the table above (within the public-domain constraint), and the wording of encouragement
messages (within the anti-goals).

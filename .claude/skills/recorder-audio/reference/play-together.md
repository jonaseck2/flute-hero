# Play together and second harmony — measured (2026-12-01)

Code: `src/game/turns.ts` (TurnsSession, `InstrumentAt` per frame), `src/game/team.ts` (TeamSession,
octave fold), `src/duet/*` (DuetJudge on 4096-sample buffers, harmonyParts, DuetSession),
`src/harmony/*` (melodyVoice, exclusion, freeScore, ladder). Offline harness:
`tests/helpers/playTogetherOffline.ts`.

- Take turns (`tests/loop/together.loop.test.ts`, Medium 0.85, 4 songs × 2 sopranos, S+A+S, 6 mixed):
  every player 100 % first try, 0 wrong. Handover: 290 ms late = Close, 380 ms = Miss for the owner.
- Team: 2 detuned sopranos, S+tenor, S+alto, 6 players → 3 stars, 0 missed. A held note across a
  repeat is a Miss (fairy-dance 20/20, farandole 26/26). Tracker range widened ±12, clamped to YIN.
- Duet gap table (`tests/loop/duet.loop.test.ts`): 2/3/4 parts at 0/−6/−12 dB, every quiet part →
  100 % non-collision hits, 0 correct→wrong, 0 missed. −20 dB fails (54–98 % hits). 245–397 µs/frame.
  Needed a ±16-cent f0 search for 4 parts at MIDI 98. Onset p95 up to 208 ms at 4 parts (not tuned).
- Duet songs (`tests/loop/duet.songs.loop.test.ts`): 4 songs × 2/3/4 parts → 100 %, 3 stars; swapped
  parts identical.
- Speaker gap table (`tests/loop/harmony.speaker.loop.test.ts`), melody triangle-soft vs player part 2:
  −20 dB 0 missed/0 wrong at 0/40/80 ms; −10 dB 5–21 missed of 96; −6 and 0 dB fail badly. Without the
  exclusion the melody alone scores 24/24 as the player. −15/−12 dB not probed.
- Free harmony (`tests/loop/harmony.free.loop.test.ts`): thirds below + 20 % sixths 72/72; all-semitone
  0/72; melody copied 0/24 per song; silence 0.
- Final-review fixes (2026-12-01): `melodyExclude` (`src/harmony/exclude.ts`) excludes every melody pitch
  sounding in [t − C − L − 0.25 s, t − C], and sets `expect` at the player time t − C − L. With the old
  single-note exclusion a silent player scored 1 hit at stored latency 0 and true delay 150 ms. Latency rows:
  150 ms 0 missed; 350 ms 0 missed (2 missed with `expect` at t − C). Exclusion runs only with output = speaker.
- `harmonyParts(song, n, insts)`: parts are checked in sounding pitch after fitOctaves, and with insts a
  second at any pitch is avoided too. DuetJudge hears a silent part a semitone or whole tone from a played
  part (above 400 Hz, where `isCollision` does not apply) as present. Tenor, soprano, alto, soprano, player 4
  silent (jingle-bells, var-tupp-ar-dod, uti-grona-lunden, nu-tandas-tusen-juleljus): written check 49/49,
  63/64, 46/46, 25/28 hits; sounding collisions only 46/49, 34/64, 40/46, 12/28; with seconds 0 hits.
- freeScore is signed: above the melody only {3, 4, 7, 8, 9} mod 12 scores. The melody an octave up scores none.
- Not covered by synthesis: real children, real phone speakers and rooms, real recorders together.

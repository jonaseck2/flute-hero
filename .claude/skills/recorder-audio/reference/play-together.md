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
- Not covered by synthesis: real children, real phone speakers and rooms, real recorders together.

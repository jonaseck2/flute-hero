# Play together (multiplayer) — design

Date: 2026-12-01. Status: approved in outline by the parent ("play together in any way shape or form,
separate scoring sure, think simple"). The technical choices below are mine; each is a row in the
tracker's Decisions sheet.

## Intent

The family plays together on one phone: the girls together, or a girl with the parent. Each player can
see their own part and their own score. It must work with the recorders the family owns (sopranos, one
alto, a tenor soon) and must not need a second phone.

## Goals

1. As many players as the mode allows, on one phone with one shared microphone (parent's ask,
   2026-12-01). The player limit comes from the mode, not from the recorder types:
   - **Take turns:** up to 6. Only one recorder sounds at a time, so detection sets no limit.
   - **Team:** any number. Everyone plays the same melody, which the mic hears as one pitch.
   - **Duet parts:** one player per part, starting at 2. Raised to 3 or 4 only if the synthetic
     test passes with that many simultaneous parts. Recorder ranges overlap (soprano, alto, tenor,
     bass), so different recorder types do not separate the parts; the expected pitches do.
2. The lanes split side by side, one column per player, and narrow as players are added. From 4
   players on (columns under 90 px at 360 px), the view switches to one column in the active
   player's colour with a strip of player badges, and the next player's badge pulses before the handover.
3. Each player gets their own grades, stars and combo. Nothing compares the players with each other.
4. Any recorder per player (soprano, alto, tenor), chosen per player.

## Non-goals and anti-goals

- No network play and no second phone (each phone hears both players anyway).
- No sibling ranking or "who won". Results show each player's own stars side by side, nothing more.
- A correct note is never marked wrong because the other player covered it. Under doubt the note
  counts as hit.

## Approaches

| Approach | What it is | Decision |
|---|---|---|
| **Take turns** | The song is split into phrases. Players alternate phrases. Only one recorder sounds at a time, so the existing solo detector judges it. | **Ship first.** Works today with no new detection. |
| **Team (unison)** | Everyone plays the same melody at the same time. One mic hears one pitch, so there is one shared score. | **Ship first.** Same detector as solo. Score shown once, labelled "Team". |
| **Duet parts** | Players play different parts at the same time. The app checks that each part's expected pitch is present (score-informed verification, research section 4). Swapped parts still score. | **Behind a toggle, after a spike.** Needs new detection. |
| Two phones, synced | Each phone listens to its own player. | Rejected: each phone also hears the other player, so it needs duet detection anyway, plus a sync protocol. |

## Second harmony is Duet with the app as a player (parent, 2026-12-01)

In Duet parts any part can be assigned to the app instead of a person. One person + the app playing the
melody is the second-harmony mode (docs/plans/2026-12-01-second-harmony-design.md); two people is Duet.
The app-played case ships first: its detection (a known signal at a known level) does not depend on
the Duet spike.

## Design

- **Mode picker** on the song screen: Solo (today), Take turns, Team, Duet. Feature id `playTogether`,
  default on; Duet is a separate feature id `duetParts`, default off until its closed-loop test passes.
- **Players:** 2 or 3, each with a colour, a name initial and a recorder type. Stored per phone in
  settings; no profiles. The phone's own recorder setting is player 1.
- **Lanes:** the play area splits into N side-by-side columns. Each column is the existing lane view
  scaled to its width (5 lanes per column; at 3 players on a 360 px phone the lane labels shrink to
  the note letter only). In Take turns the inactive column dims and shows "Your turn in 2 bars".
- **Take turns:** phrases come from the phrase splitter (goals plan). Player 1 takes phrase A, player 2
  phrase B, and so on, wrapping for 3 players. A one-bar count-in before each handover.
- **Team:** one column, one score, the combo is shared. The end screen says "Team" and shows the team's
  stars.
- **Duet parts:** a second part is needed. v1 sources: library songs with a written second part (none
  yet), or a generated harmony a third or sixth below the melody, kept off unisons, octaves and twelfths
  on scored notes (research section 5, B2). Detection: set membership at the expected pitches with
  narrowband onsets per part. Collision notes count as hit.
- **Scoring:** each player's runs are stored under their own key per song, so the leaderboard stays
  personal. Run stats for drills and progression come only from Solo and Take-turns phrases a player
  played alone; Team and Duet runs write no per-player evidence.

## Verification (closed loop)

- Take turns and Team: the virtual player renders the performance (two timbres for Take turns, a summed
  unison for Team), the offline harness runs it through the same code path, and the test asserts the
  per-player grades.
- Duet parts: the virtual player renders two parts mixed at player gaps of 0, −6, −12 and −20 dB and
  intervals from unison to a twelfth. A gap table records hit rate per part; the toggle turns on by
  default only if non-collision notes reach ≥ 95 % hits with 0 correct notes marked wrong at gaps down
  to −12 dB.
- Human checks (tracker): two kids, two sopranos, one phone on the table; the alto with a soprano; the
  poly-test takes D1 and D2.

## Left to the builder

The column layout at 3 players, the exact count-in length, the harmony generator's voice-leading
rules within the constraints above.

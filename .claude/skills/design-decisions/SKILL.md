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
- **Rejected: optional notes on Easy** (parent, 2026-11-30). Easy is slower, not thinner. Revisit if songs gain ornaments (then put them on Hard).
- **Rejected: sibling leaderboard.** Research links sibling comparison to conflict, hardest on the younger child. The leaderboard shows only your own runs.
- **Rejected: browser echo cancellation and noise suppression.** They distort sustained recorder tones. For the band, use score-informed detection and low voicings, with headphones as the fallback (docs/research/2026-11-30-polyphonic-detection-research.md).
- **Rejected: an ML pitch model (CREPE).** YIN measured 95–100% (see recorder-audio).
- **Library.** Public-domain melodies only. Five songs written from memory were removed as unreliable; re-add them only from a verified source. Copyrighted school songs are recorded by the family and never committed.
- **Tone feedback** never changes grades or score. It only rewards clean notes (gold ring).
- **Instruments.** Soprano, alto and tenor are a per-phone setting. Alto reads at sounding pitch with baroque F fingering; tenor uses soprano fingering one octave lower. A song moves by octaves (alto also by a fifth) to fit the instrument. The shifted copy is never stored, progress stays keyed by the song, and run stats are stored in original pitch. Rejected: converting only at the detector (the lanes and legend would show the wrong notes), and separate song copies per instrument (progress would split).

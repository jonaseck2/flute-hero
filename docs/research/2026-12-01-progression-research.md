# Progression research — Path and Explorer on one skill map

Date: 2026-12-01. Input to a design spec. Scope: soprano recorder, written pitch.

## 1. Learning orders in published methods

| Method | First notes | Then | Late or excluded | Source |
|---|---|---|---|---|
| Recorder Karate (US) | B A G (White, "Hot Cross Buns") | low E (Green), low D (Purple), high C and D (Blue), F♯ (Red), new rhythms only (Brown), "Ode to Joy" (Black) | low C, F, B♭ are outside the belts | [dynamicmusicroom](https://dynamicmusicroom.com/recorder-karate/), [Everett SD](https://www.everettsd.org//cms/lib/WA01920133/Centricity/Domain/2764/Recorder%20Karate.pdf) |
| Sweet Pipes Book 1 (US) | G A B | high C, high D, F♯, low E, high E, low D, C♯, low C, F, B♭, G♯ (12 units) | — | retailer contents list via search, not opened: [Walmart](https://www.walmart.com/ip/24212489). Verify before use. |
| Schott "Fun and Games" Book 1 (UK) | B A G E C′ … | Book 2: low C, D″, E″, F″, B♭ | Book 3: range to C‴ | [Presto](https://www.prestomusic.com/sheet-music/products/9587362--fun-and-games-with-the-recorder-tutor-book-1) |
| Flötenzirkus 1 (DE) | h, g … low d | range c′–d″ | accidentals and overblowing excluded from Vol. 1 | [Hugendubel](https://www.hugendubel.de/de/buch/rainer_butz_hans_magolt-floetenzirkus_1-2725176-produkt-details.html) |
| Swedish: Blåsbus 1 (Utbult), Blockblås 1 (Grennäs), Ett tu tre 1 (Pulsen) | contents not online | — | — | [Adlibris](https://www.adlibris.com/sv/bok/blasbus-1-sopranblockflojt-nyborjarskola-for-sopranblockflojt-9789187631184), [Musikskolan](https://www.musikskolan.se/sv/artiklar/blockblas-1.html) |
| Borgå (FI, Swedish-language) music-school plan | breath, tone, tonguing, fingering | one-octave scales at the first level | — | [Porvoo](https://www.porvoo.fi/app/uploads/sites/9/2022/01/Trablasinstrument-laroplan-2019.pdf) |

**Not retrieved:** Trapp, Mollenhauer, Moeck, Dolmetsch tables of contents, and the ABRSM and Trinity descant scale lists. The ABRSM page returned 403. The Trinity 2017–2020 copy returned 404. The only confirmed exam fact is that ABRSM Grades 1–3 contain three pieces, scales and arpeggios, sight-reading and aural tests ([Orpheus](https://www.orpheusmusic.com.au/blogs/recorder-exams/abrsm-associated-board-of-the-royal-schools-of-music)).

**Fingering system.** On a baroque recorder, F♮4 is a forked fingering and B♭4 a cross fingering. On a German recorder, F is a simple fingering ([MusicPlay](https://store.musicplay.ca/pages/soprano-recorder-fingerings-german-baroque)). High E is the first pinched (half-thumb) note ([MuseScore](https://musescore.com/articles/materials/recorder/recorder-notes), via search summary). The app does not know which system the children use. Ask once at setup.

### Consensus order and disagreements

Consensus: B A G → high C, D → low E, D → F♯ → low C, F, B♭ → C♯ and upper octave. Every source starts with B A G.

- **Low E/D before or after high C/D.** Recorder Karate teaches low notes first. Sweet Pipes teaches high C/D first.
- **High E.** Sweet Pipes teaches it in unit 6. Flötenzirkus keeps Vol. 1 at or below d″. The children's sheets follow the early option: 8 of the 19 sheet songs reach E5.
- **Rhythm.** No source gave a rhythm order. The order in §3 comes from the library data: quarter/half → eighth → dotted half (3/4) → dotted quarter → 6/8 → sixteenth and dotted eighth → syncopation.

## 2. Skill map (31 nodes)

The game already records: `midi`, `prevMidi`, `grade`, `cents`, `clean`, `dtMs` per note, and `wobble`, `clarity`, `attack`, `squeak` per held note. The virtual player `renderPerformance` takes `wrongAt`, `centsOffset`, `wobbleCents`, `squeakAt`, `mergeRepeats`, `lateMs`, `jitterMs`, `tempo`.

**Mastery rule (all note and rhythm nodes):** ≥ 85 % first-try correct over ≥ 8 occurrences in ≥ 2 sessions. This is Bayesian knowledge tracing reduced to a threshold ([Corbett & Anderson](https://link.springer.com/doi/10.1007/BF01099821)). **Closed-loop test pattern:** render a song clean, then render it with the skill removed. The detector must say "mastered" for the first and "gap" for the second.

| Id | Skill | Needs | Detect | Remove the skill in the render |
|---|---|---|---|---|
| N1 | B A G | — | notes 67/69/71 | `wrongAt` B→A |
| N2 | C5 | N1 | note 72 | `wrongAt` C5→B4 |
| N3 | D5 (thumb off) | N2 | note 74, transition 72↔74 | `squeakAt` on D5 |
| N4 | low E | N1 | note 64, squeak rate | `squeakAt` on E4 |
| N5 | low D | N4 | note 62, squeak rate | `squeakAt` on D4 |
| N6 | low C | N5 | note 60 | `squeakAt` on C4 |
| N7 | F♯4 | N4 | note 66 | `wrongAt` F♯→G |
| N8 | F♮4 (fork on baroque) | N7 | note 65 | `wrongAt` F→F♯ |
| N9 | B♭4 (cross) | N2 | note 70 | `wrongAt` B♭→B |
| N10 | C♯5 | N3 | note 73 | `wrongAt` C♯→C |
| N11 | E5 (half-thumb) | N3, N4 | note 76, cents, squeak | `centsOffset` +40 or `squeakAt` on E5 |
| N12 | F5, F♯5, G5 | N11 | notes 77–79 | `squeakAt` on those notes |
| N13 | A5 and above | N12 | notes ≥ 81 | `squeakAt` |
| T1 | Tonguing repeats | N1 | repeated-note pairs not merged | `mergeRepeats: true` |
| T2 | Steady air | N1 | wobble ≤ 12 cents, \|cents\| ≤ 25 | `wobbleCents: 30` |
| T3 | Soft low air | N5, T2 | squeak = 0 on notes ≤ 64 | `squeakAt` on low notes |
| T4 | Slurs | T1 | **new detector:** pitch change with no attack clarity dip | render slurred vs tongued attacks |
| T5 | Thumb-break transitions | N3, N11 | `prevMidi→midi` crossing 72/74/76 | `wrongAt` at those transitions |
| R1 | Quarter, half, whole, rests | — | \|dtMs\| in window | `jitterMs: 150` |
| R2 | Eighths | R1 | dtMs on 0.5-beat notes | `jitterMs` on 0.5-beat notes only |
| R3 | Pickup | R1 | first-note dtMs | `lateMs` on note 0 |
| R4 | Dotted quarter–eighth | R2 | dtMs on the eighth after 1.5 | render evened pair, score as dotted |
| R5 | Sixteenths | R2 | dtMs on 0.25-beat notes | render at `tempo` 0.8 within the run |
| R6 | Dotted eighth–sixteenth | R4, R5 | dtMs on 0.75/0.25 pairs | render evened pair |
| R7 | Syncopation | R4 | dtMs on notes starting at x.5 with ≥ 1 beat | render shifted to the beat |
| M1 | 3/4 meter | R1 | grade in 3/4 songs | — (aggregate of R nodes) |
| M2 | 6/8 compound | R4 | grade in 6/8 songs | render 6/8 as straight eighths |
| K1 | Keys C, G, F, D, minor | N7–N10 | per-key first-try rate | `wrongAt` on key accidentals |
| P1 | Full tempo | any | 3★ at 100 % tempo | `tempo: 0.7` |
| E1 | Echo a phrase | N1 | §4 echo task: pitch sequence match | `wrongAt` one note |
| E2 | Sight-read without Listen | N1 | grade on runs with no Listen first (**needs a flag**) | — (logging check) |

Dynamics are left out: recorder pitch rises with air pressure. T2 covers breath.

## 3. Path — 13 stations

Computed from `src/library/songs.ts`: a song sits at the first station that has introduced all its notes, lengths and meter. High E sits at station 5 because 12 of 24 songs need it.

| # | New skill | Library songs | Intermission (≤ 60 s) |
|---|---|---|---|
| 1 | B A G, R1, T1 | **none** | echo 3-note phrases (E1) |
| 2 | C5, D5 | jingle-bells | long-tone needle on D5 (T2) |
| 3 | low E, low D | **none** | soft low D, 4 s, no squeak (T3) |
| 4 | eighths, pickup | ulv-rav-och-hare, french-branle | tonguing ×8 (T1) |
| 5 | E5 half-thumb | blinka-lilla-stjarna, broder-jakob, gubben-noak, ba-ba-vita-lamm | D5↔E5 transition drill (T5) |
| 6 | 3/4 | uti-grona-lunden, langdans-fran-skane | echo a waltz bar |
| 7 | F♯, key G | nu-tandas-tusen-juleljus, nu-gronskar-det, 300-arig-koral, den-blomstertid-nu-kommer, fairy-dance, vysjnij-volotjok | G-major scale with the needle |
| 8 | dotted quarter | vinden-gar-i-traden, skye-boat-song, det-stod-en-jungfru | dotted-rhythm drill (march click) |
| 9 | 6/8 | farandole, tra-pa-nalen, imse-vimse-spindel | echo a 6/8 bar |
| 10 | sixteenths, dotted eighth | var-tupp-ar-dod, evighetspolskan | sixteenth run ×4, +10 % tempo |
| 11 | low C, F, B♭, F5; keys C and F | kling-klang | F↔F♯ pair drill |
| 12 | C♯, upper octave, slurs | **none** | slur pair drill (T4) |
| 13 | syncopation | **none** | echo a syncopated bar |

**Proposed PD additions.** Each tune needs an opened PD source in `LIBRARY_SOURCES` before entry (goals design rule). Candidate sources: [IMSLP](https://imslp.org), [Mutopia](https://www.mutopiaproject.org), [FolkWiki](https://www.folkwiki.se) for Swedish traditional tunes. Check each FolkWiki transcription's own licence.

| St. | Tune | Why |
|---|---|---|
| 1 | Hot Cross Buns (trad.) | Recorder Karate White Belt, B A G only |
| 1 | Au clair de la lune (French trad.) | G G G A B A G B A A G in G |
| 1 | Mary Had a Little Lamb (L. Mason, 1830) | B A G with quarters and halves |
| 2 | Ode to Joy, phrase 1 (Beethoven) | G–D5, quarters, Recorder Karate Black Belt |
| 3 | Old MacDonald (trad.) | Recorder Karate Purple Belt, low D |
| 3 | Go Tell Aunt Rhody (trad.) | stepwise, quarters, low notes in G |
| 11 | Aura Lee (Poulton, 1861) | F major, B♭ |
| 11 | Vem kan segla förutan vind (Swedish trad.) | minor, F♮ in D minor |
| 12 | Joy to the World (L. Mason, 1839) | descending scale from G5 in G |
| 12 | Amazing Grace (1835 tune) | 3/4, slurred pairs |
| 12 | Greensleeves (trad.) | 6/8, E minor, C♯ and D♯ |
| 13 | When the Saints (trad.) | ties across the beat |
| 13 | Oh! Susanna (Foster, 1848) | syncopated eighths |
| 13 | Swing Low, Sweet Chariot (spiritual) | syncopation, low D |

**Unlock rule.** A station counts as done when its skill nodes reach mastery from any play, including free play. The other way to complete it is Medium 2★ on 3 of its songs. On first launch, existing store data credits stations at once. The children's library shows they already play through station 10. Without the credit, an 11- or 13-year-old starts at B A G. Their frontier is stations 11–13, the stations with the fewest songs.

**Too hard / monotonous.**
- One new skill per station, styles mixed (dance, song, chorale, non-Swedish tune).
- Every station holds 1 review song from an earlier station. Spaced and interleaved practice gives more errors during practice and better retention later ([Bjork & Bjork 2011](https://bjorklab.psych.ucla.edu/wp-content/uploads/sites/13/2016/04/EBjork_RBjork_2011.pdf)). Interleaved practice outperformed blocked practice in advanced clarinettists ([Carter & Grahn 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC4989027)).
- Flow research ties enjoyment to a challenge near skill level, with individual variation ([Engeser & Rheinberg 2008](https://www.uni-trier.de/fileadmin/fb1/prof/PSY/PGA/bilder/Engeser___Rheinberg_2008.pdf)). The existing Easy/Medium/Hard tempo levels cover that variation. Path does not add its own difficulty.

## 4. Explorer — the parent

**Placement (≤ 3 min).**
1. Range sweep, 20 s: "play your lowest note, then up to your highest." Sets N4–N13 from squeak-free extremes.
2. Echo ladder, 6–8 items × 12 s. The app plays a 2-bar phrase and the player plays it back. A 1-up/1-down staircase picks the next item from the skill map: B A G step, low D leap, F♯, E5, dotted, 6/8, F/B♭, C♯.
3. A tune you know, 45 s, any key. Gives the pitch histogram (key, accidentals) and the rhythm types used.
4. One library song read from the staff with Listen hidden. Measures E2.

**Gap analysis.** The same mastery rule as §2 runs on all Explorer and free-play data. A gap is a node with evidence below threshold whose prerequisites are mastered. The prediction: a by-ear player has strong E1 and keys and weak E2, F♮/B♭ and rhythm notation (R4–R7).

**Challenge cards.** Three cards at a time, each tied to one gap: a 30–60 s drill, one song that uses the skill, and an "ignore this gap" action. The player picks the card.

**Ear tasks.** Echo (E1), "find the first note" of a known tune, "fix the wrong note" (the app plays a phrase with one error), and "play Blinka starting on D" (transpose by ear). Scoring compares pitch sequence and contour and ignores timing.

**Adult motivation.**
- Adults want say over content and learn from problems with immediate relevance ([Knowles, via Warwick](https://warwick.ac.uk/fac/soc/cte/pintra/mdp/unit1/unit1a/andragogy_-_knowles_1.docx)). The parent's goal songs ("Anthem", the Colonization marches) serve as the problems.
- Adult amateurs who see themselves as learners have distinct needs for instruction and encouragement ([Pitts & Robinson 2016](https://eprints.whiterose.ac.uk/id/eprint/101249/1/-BME-S0265051716000152a.pdf)).
- Informal learners start from music they know and copy recordings by ear ([Green, UCL](https://www.ucl.ac.uk/ioe/research-projects/2018/oct/adapting-popular-musicians-practices-classroom)). Musicians with vernacular experience needed fewer trials to play melodies back by ear ([Woody & Lehmann 2010](https://bvbvf1.bib-bvb.de/vufind/PrimoRecord/cdi_proquest_journals_603218323)). Explorer starts from that strength.
- Children's motivation is usually framed by self-determination theory: autonomy, competence, relatedness ([Wieser & Müller, AAU](https://aau.at/wp-content/uploads/2024/10/motivational-profiles-in-instrumental-music-learning-perspectives-on-self-determination-theory_publiziert.pdf)). No source found compares adults and children directly.

## 5. Coexistence

- **Persona per profile.** "Who's playing?" sets the home: Path for a child, Explorer for an adult. Both stay one tap away.
- **One skill map, separate evidence.** Each profile has its own node states. Nothing shows one profile's map, stars or stations to another. This continues the rejected sibling leaderboard ([gamification research](2026-11-30-gamification-research.md)).
- **"No songs locked behind progress" stays.** The rule is in [learning-levels design](../plans/archive/2026-11-30-learning-levels-design.md), line 43. Path is a recommended order over an open library:
  - All stations are visible and tappable. A station ahead of the player shows "ahead of your path — try it anyway" and opens normally.
  - Completing a station earns a stamp. It never gates a song, level or theme.
  - Explorer has no locks at all.

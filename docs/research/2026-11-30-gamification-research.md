# Gamification research for Flute Hero

Date: 2026-11-30. Question: which Guitar Hero / Rock Band mechanics and Easy / Medium / Hard levels make 11- and 13-year-olds try harder songs, practise longer and come back?

Evidence: **strong** = meta-analysis or replicated experiment. **medium** = single study or vendor test. **weak** = wiki, review or blog.

## 1. Rhythm-game mechanics as built

**Timing windows.** Rock Band accepts a hit inside a 100 ms "slop window" and offers calibration because TV audio can add 30 ms of delay ([Harmonix blog](https://www.harmonixmusic.com/blog/rock-band-10th-anniversary-blogs-james-fleming)). DDR (3.9 series, community-measured) uses ±22.5 ms Marvelous, ±45 Perfect, ±90 Great, ±135 Good and ±180 ms Boo ([atwiki](https://w.atwiki.jp/iamkenzen/pages/203.html)). osu! derives windows from one "overall difficulty" value: the 300 window is 80 − 6×OD ms and the 50 window is 200 − 10×OD ms ([osu! wiki](https://osu.ppy.sh/wiki/Overall_difficulty)).

**Tier names.** DDR: Marvelous / Perfect / Great / Good / Boo / Miss. osu!: 300 / 100 / 50 / Miss. Just Dance: Perfect / Super / Good / OK / X, where X means the move did not register ([Ubisoft](https://ubisoft.com/en-ca/game/just-dance/2025/news-updates/6JSYL277Jds6As65yqtAvr/new-era-new-scoring), [ludo.guide](https://www.ludo.guide/guide/just-dance-2024-edition/understanding-scoring-feedback/interpreting-coach-feedback)). Guitar Hero shows only hit or miss.

**Score and combo.** Rock Band 2 raises the multiplier to 2× at 10 consecutive notes, 3× at 20 and 4× at 30. Bass continues to 6× ([ludo.guide](https://www.ludo.guide/guide/rock-band-2/scoring-tracks)). One miss resets it. Beat Saber steps 1× → 2× → 4× → 8× and halves the multiplier on a miss instead of resetting it ([BSMG wiki](https://bsmg.wiki/ranking-guide)). Just Dance 2023 drops its "On Fire" bonus by one level on a Good and ends it only on an OK ([Ubisoft](https://ubisoft.com/en-ca/game/just-dance/2025/news-updates/6JSYL277Jds6As65yqtAvr/new-era-new-scoring)). Star Power doubles the multiplier while active ([Giant Bomb](https://giantbomb.com/wiki/Concepts/Star_Power)).

**Star ratings.** Rock Band 2 gives 1–5 stars at 15 / 35 / 50 / 75 / 100 % of a song's base score, and gold stars above that on Expert only ([ludo.guide](https://www.ludo.guide/guide/rock-band-2), [Giant Bomb](https://giantbomb.com/wiki/Concepts/Five_Gold_Stars)). Yousician gives 1 silver to 3 gold stars per song part. Gold requires every note right with good timing ([Yousician support](https://support.yousician.com/hc/en-us/articles/208014795-How-song-score-is-calculated)).

**Fail states.** Rock Band ends a song on an empty crowd meter. Rock Band 3 lets the player switch No Fail on from the fail screen and continue ([Engadget](https://www.engadget.com/2010/08/03/how-rock-band-3-updates-the-core-experience/)).

**Difficulty tiers.** Guitar Hero Easy uses 3 of 5 frets, rare chords and a slow highway. Medium adds the 4th fret ([Guitar Hero wiki](https://guitarhero.fandom.com/wiki/Easy)). Rock Band difficulty changes "the number and rate" of notes ([Wikipedia](https://www.wikipedia.org/wiki/Rock_Band_3)). Tiers thin the chart at full tempo. Most Guitar Hero Live players stayed on Medium ([GamesRadar](https://www.gamesradar.com/guitar-hero-live-controller)).

**Rocksmith (real guitar).** The player does not pick a level. Each phrase starts at low note density and gains notes while accuracy stays high. A weak phrase drops the next one back. The game stores the reached level per phrase for the next play ([GameRevolution](https://www.gamerevolution.com/?p=53413), [CustomsForge](https://customsforge.com/topic/22549-alternative-ways-of-creating-dynamic-difficulty/)). Rocksmith 2014 reports a mastery percentage per song, and 100 % mastery earns an achievement ([Steam](https://steamcommunity.com/stats/221680/achievements/)). Reviewers criticised the missing manual override ([GameRevolution](https://www.gamerevolution.com/?p=53425)).

## 2. Apps for real instruments

- **Yousician** has a Practice mode with automatic tempo from 25 % to 125 % in 5 % steps, plus a manual slider. Stars and points are earned only in Play mode ([Yousician support](https://support.yousician.com/hc/en-us/articles/204796991-Practice-and-Play-modes-in-piano)).
- **Melodics** scores 0–100 from perfect, early and late notes. Wrong-note penalties start only at grade 5 or level 5. An acoustic-drum note that is in time but uncertain in pitch counts as perfect ([Melodics](https://www.melodics.com/support-articles/support-scoring)). Its streak needs 5 minutes a day. Total-play-time trophies never reset ([Melodics](https://support.melodics.com/en/articles/6777043-what-are-streaks)).
- **Flowkey** wait mode holds the song until the correct note sounds. Reviewers report that the microphone misses correct notes and that noise confuses it. Flowkey's own help says MIDI gives "nearly perfect" recognition and the microphone does not ([Flowkey help](https://help.flowkey.com/en/articles/651003-can-i-use-an-acoustic-piano-with-flowkey), [epianos](https://www.epianos.co.uk/how-does-flowkey-work/)).
- **Simply Piano** complaints include "did not register half my correct notes" and "it would not let me move on" ([unstar.app review roundup](https://unstar.app/fr/blog/yousician-simply-piano-flowkey-fender-play-music-learning-apps-ranked-2026)). Simply Guitar sells streak freezes ([Simply help](https://piano-help.hellosimply.com/en/articles/15932049-streaks-and-streak-freezes-in-simply-guitar)).
- **Trala** (violin) scores pitch and rhythm per note ([App Store](https://apps.apple.com/us/app/id1143205265)).
- **Duolingo** reports that a high daily goal made learners less likely to keep a streak. Splitting the streak from the goal raised the share of learners on a streak ([Duolingo blog](https://blog.duolingo.com/improving-the-streak)).

Mis-detection is the most frequent microphone complaint in these sources. In a wait mode it blocks the child.

## 3. Motivation research

- **Self-determination theory and quitting music.** Young people who stopped music lessons reported lower competence, autonomy and relatedness, and more feelings of pressure and incompetence ([Evans, McPherson & Davidson 2013, Psychology of Music](https://selfdeterminationtheory.org/wp-content/uploads/2021/06/2013_EvansMcPhersonDavidson_Roleof.pdf)). Medium.
- **Game elements map to specific needs.** In a randomised experiment, badges, leaderboards and performance graphs raised competence satisfaction. Teammates and story raised relatedness. No element raised autonomy ([Sailer et al. 2017](https://opus.bibliothek.uni-augsburg.de/opus4/files/109059/109059.pdf)). Medium.
- **Expected rewards.** A meta-analysis of 128 experiments found that expected, tangible rewards contingent on engagement or performance reduced free-choice intrinsic motivation (d ≈ −0.28 to −0.40). Unexpected rewards did not ([Deci, Koestner & Ryan 1999](https://pubmed.ncbi.nlm.nih.gov/10589297/)). Strong, with a published dispute.
- **Praise type.** Process and mastery praise raised children's intrinsic motivation. Social-comparison praise lowered it under uncertainty ([Henderlong & Lepper 2002](https://pubmed.ncbi.nlm.nih.gov/12206194/), [Corpus et al. 2006](https://www.reed.edu/psychology/motivation/assets/downloads/Corpus_Ogle_LoveGeiger_2006.pdf)). Strong.
- **Mastery vs performance goals.** Mastery goals produce persistence. Performance goals produce failure avoidance, and performance-avoidance goals link to negative affect ([Ames 1992 via OSU summary](https://education.okstate.edu/site-files/documents/motivation-classrooms/motivation-minute-achievement-goal-orientations.pdf), [PMC review](https://pmc.ncbi.nlm.nih.gov/articles/PMC4871878)). Strong.
- **Practice in children.** Children aged 7–9 showed little self-monitoring over 3 years ([McPherson & Renwick 2001](https://findanexpert.unimelb.edu.au/scholarlywork/1369064-a-longitudinal-study-of-self-regulation-in-children%27s-musical-practice)). Amount of practice predicts achievement across 5 ability groups ([Sloboda et al. 1996](https://findanexpert.unimelb.edu.au/scholarlywork/1346170-the-role-of-practice-in-the-development-of-performing-musicians)). Medium.
- **Challenge-skill balance.** Players reported more flow in balanced Tetris than in fixed Tetris. A CHI 2016 study found no change in experience from automatic adjustment ([survey](https://arxiv.org/pdf/2007.07220), [Smeddinck et al.](https://www.cs.mcgill.ca/~jeromew/data/COMP766/CHI2016/p5595-smeddinck.pdf)). Mixed.
- **Leaderboards.** Bottom-ranked students were demotivated. Middle and bottom ranks reported peer pressure, and relative boards reduced that ([HKU study](https://hub.hku.hk/bitstream/10722/368255/1/content.pdf), [Nicholson course study](https://www.smhp.psych.ucla.edu/pdfdocs/gamil.pdf)). Medium. Between 2 siblings, one is always last.
- **Siblings.** Higher sibling social comparison predicted more depressive symptoms and more conflict, and younger siblings compare more than older ones ([J Youth Adolesc 2015](https://link.springer.com/content/pdf/10.1007%2Fs10964-015-0327-8.pdf)). Medium. The 11-year-old is more exposed.
- **Streaks.** No peer-reviewed study of streak anxiety was found. One missed day did not affect habit formation ([Mobbin, citing Lally](https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs)). Weak.

## 4. Negative tiers and a never-shaming design

A false "Miss" fails the design brief. A false hit costs only score accuracy. Melodics applies this asymmetry: uncertain acoustic input counts as perfect. Rules:

1. Show only positive labels: **Perfect / Great / Good**. A miss gets no label, no sound and no colour. The expected note stays visible in neutral grey.
2. Resolve ambiguity upward. If pitch confidence or timing sits on a tier boundary, award the better tier.
3. Window = musical tolerance + measured detection jitter + latency. Rock Band uses 100 ms with calibration. A phone microphone adds onset delay and jitter, so the hit window must not fall below the current ±250 ms. Harder levels narrow only the *Perfect* band.
4. Never show a number that can drop. Show song mastery and stars as best-ever values, as the game already does with "improved since last time".
5. Combo reset is a visible punishment, and with 95–100 % detection a false reset will occur in most long songs. Use Beat Saber halving or Just Dance step-down, or show the streak only after the song.

## 5. Ranked mechanics for Flute Hero

| # | Mechanic | Serves | Evidence | Risk (audience / mic) | Cost | GH verdict |
|---|---|---|---|---|---|---|
| 1 | Positive-only tiers (Perfect/Great/Good), misses silent, ties resolve upward | longer play | strong (praise, mastery goals) | low | low | **Adapt** |
| 2 | Per-song mastery % per level, best-ever only, never decreases | harder songs, return | medium (Rocksmith, Sailer) | low | low | Adapt |
| 3 | Easy/Medium/Hard presets with optional "ghost" notes (§6) | harder songs | medium (GH, Rocksmith) | medium: chart thinning per song | med | **Adapt** |
| 4 | "Ready for Medium?" invitation after 3 stars on Easy, child decides | harder songs | medium (flow, autonomy) | low | low | new |
| 5 | Auto-tempo in Practice: +5 % after a clean pass, −5 % never shown | harder songs | medium (Yousician, Rocksmith) | low | med | Adapt (Rocksmith) |
| 6 | Section loop with "repeat this part" hint for the weakest 4 bars | longer play | medium (McPherson) | low | med | Adapt (Riff Repeater) |
| 7 | Soft weekly goal (e.g. 3 days × 5 min), freeze built in, no loss shown | return | medium (Duolingo, Melodics) | medium: loss aversion | low | new |
| 8 | Family goal: shared minutes or shared song collection, no ranking | return | medium (relatedness, SDT) | low | low | Adapt (band mode) |
| 9 | Surprise cosmetic unlocks (note skins) at mastery milestones, unannounced | return | strong (unexpected rewards) | low | med | new |
| 10 | Score with step-down multiplier, shown after the song | longer play | weak | medium: false resets | low | **Adapt, softened** |
| 11 | Clean-run badge per song and level, additive only | harder songs | weak | low | low | Adapt (full combo) |

**Reject:** fail state and crowd meter (shaming). Star Power activation (both hands are on the recorder, and the window adds complexity). S/A/B letter grades (performance-goal framing, and a grade can fall). Sibling leaderboard (§3). Locking school songs behind progress (removes autonomy). Hard reset of the combo.

## 6. Easy / Medium / Hard for a recorder

| | Easy | Medium | Hard |
|---|---|---|---|
| Tempo (Play along) | 70 % | 85 % | 100 % |
| Hit window | ±300 ms | ±250 ms | ±250 ms |
| Perfect band | ±150 ms | ±100 ms | ±60 ms |
| Required notes | strong-beat and long notes | all except fast runs and ornaments | all |
| Other notes | ghost: shown faint, bonus if played, ignored if not | ghost | none |
| High register (thumb-hole notes) | ghost | required | required |
| Default mode | Practice | Play along | Play along |

Ghost notes replace transposition, which the family recordings rule out. The backing track fills the gaps. Thinning rule: keep notes on beats 1 and 3 and notes ≥ a quarter note, and make repeated pitches ghosts. A per-song override file handles exceptions.

Levels should sit beside the tempo slider, not replace it. The level sets the slider's default value. The slider stays under "More" for practice at 50 % on a hard passage. Rocksmith reviewers asked for manual control ([GameRevolution](https://www.gamerevolution.com/?p=53425)), and Yousician ships both. Stars and mastery are stored per level, so moving to Medium never shows a lower number against an Easy result.

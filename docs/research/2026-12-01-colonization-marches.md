# Colonization (MicroProse, 1994) marches and tunes

Researched 2026-11-30. Single secondary source for the full list: Civilization Wiki "Soundtrack (Col)" (S1), which cites Mirsoft for composers. Tune identifications are fan work. No game manual or official soundtrack listing was reachable. The Mirsoft, MobyGames, TuneArch and ttadev pages returned errors or blocks.

Composers credited on S1: Anthony Putson, Allister Brimble (Amiga arrangements), Ken Lagace (DOS), Jeff Briggs (DOS), Roland Rizzo (DOS). The game's own credits are reported as incorrect (S3, S4). Which person wrote or arranged which track is unknown.

Neither "The British Grenadiers" nor "Yankee Doodle" appears on any Colonization list found. "British Grenadiers" is attributed to the Pirates! English theme (S2).

## Table

| Tune | Origin | PD melody? | Confidence | Source |
|---|---|---|---|---|
| York Fusiliers | British regimental march, later US fife march and country dance (also "Shenandoah", "The Convention") | Yes | High on identity | S1, S2 |
| Washington Artillery March | Unknown. No match found in any tune index | Unknown | Low. Unidentified | S1, S2 |
| Road to Boston | Revolutionary fife march, possibly from British "Road to London" | Yes | High | S1, S5 |
| Love Forever ("Washington Forever") | Northern English reel | Yes | Medium. S2 lists it as unidentified | S1 |
| Independence Way | Unidentified | Unknown | None | S1, S2 |
| The Reveille ("First Camp") | Revolutionary reveille tune | Yes | Medium | S1 |
| Successful Campaign ("Success to the Campaign") | English country dance ("Bath Frolick"), used as fife march. Plays on battle wins | Yes | High | S1, S6 |
| Morelli's Lesson ("Murillo's Lesson") | Probably by Morelli, c. 1800. In Cushing's Fifer's Companion (1805) | Yes | High on identity | S1, S7 |
| To Arms ("Here's to the Maiden") | "The General Toast", from Sheridan's School for Scandal (1777) | Yes | Medium | S1 |
| God Save the King | British anthem, plays for the English | Yes | High | S1 |
| La Marseillaise | 1792, plays for the French | Yes | High | S1 |
| Marcha Real / Marcha Granadera | Spanish royal march, plays for Spain | Yes (melody) | Medium. S1 gives no date | S1 |
| Wilhelmus | Dutch, 16th century, plays for the Dutch | Yes | High | S1 |
| Fisher's Hornpipe, Hole in the Wall, Bonny Morn, Nightingale, Misty Moisty Morning | Traditional. S1 says the game versions follow recordings by The Virginia Company | Yes (melody) | Medium. Recording lineage is a fan claim | S1, S2 |
| Jine the Cavalry, Old Joe Clark, Shady Grove, My Home's Across the Blue Ridge Mountains ("Smoky Tune") | Traditional or Civil-War-era | Yes | Medium. Smoky Tune also guessed original by one poster (S3) | S1, S2, S3 |
| Cornwall | Albert d'Ossche, dulcimer piece, 1972 | No. In copyright | Medium | S1, S2 |
| Bird Song | New England folk variant of "Twa Corbies" | Likely. Modern version by Lesley Nelson-Burns is unclear | Low | S1, S2 |
| Fiddler's Dance, Little Fiddle, Tenochtitlan, Pizarro at Cuzco, Natives, Indian Victory, organ fanfare | Unidentified, or likely original game music | Unknown | None | S1, S2 |

Sources:
- S1 https://civilization.fandom.com/wiki/Soundtrack_(Col) (fetched via the MediaWiki API)
- S2 https://forums.civfanatics.com/threads/colonization-soundtrack.125060/latest
- S3 https://boards.straightdope.com/t/the-music-from-the-original-sid-meiers-colonization/609006
- S4 https://en.wikipedia.org/wiki/Jeff_Briggs and https://www.exotica.org.uk/wiki/Colonization (Amiga MOD files, Brimble)
- S5 https://en.wikipedia.org/wiki/The_Road_to_Boston
- S6 https://tunearch.org/wiki/Annotation:Success_to_the_Campaign
- S7 https://tunearch.org/wiki/Annotation:Murillo's_Lesson and https://cdss.org/elibrary/Easmes/Source5/S053877.htm

## Which can go into a public-domain library

Transcribe from an old source, never from the game. The game's arrangements and recordings may carry copyright. The melodies below predate 1900 and are safe.

- York Fusiliers: Cushing, Fifer's Companion (Salem, 1805), per TuneArch. Also the Emmett Drummer's & Fifer's Guide, https://imslp.org/wiki/The_Drummer%27s_%26_Fifer%27s_Guide_(Emmett,_Daniel_Decatur). Not confirmed that either prints this tune. Check the page images.
- Road to Boston: early 19th-century fife manuscripts and tutors. Check Library of Congress and the Company of Fifers and Drummers archive. Source page not verified.
- Success to the Campaign: many fife manuscripts, per TuneArch. Look in Cushing (1805) and Village Fifer (1808).
- Morelli's Lesson: Cushing (1805), Hazeltine (1810), Steele (1815), per the CDSS index above.
- To Arms: 1777 stage origin. Look in 19th-century fife tutors. Not verified.
- National tunes (Marseillaise, God Save the King, Wilhelmus, Marcha Real): any 19th-century anthem collection on IMSLP.
- Reveille and Love Forever: 18th-century country dance and fife collections on IMSLP and the Library of Congress. Source not verified.

Exclude: Cornwall (d'Ossche, 1972), Washington Artillery March, Independence Way and the Indian tunes until identified.

Open check: the S1 identifications come from fan work. Confirm each melody against the cited old source before shipping.

## Sources used for the library (2026-12-01)

Each added song has a `LIBRARY_SOURCES` entry and a `// Source:` comment in `src/library/songs.ts`. Notes come from the cited ABC or LilyPond transcription of the named old book, converted note for note. Repeats are played as marked. Every key is as printed and fits MIDI 60–86, so no song is shifted.

| Tune | Library id | Old source | Transcription opened |
|---|---|---|---|
| York Fusiliers | `york-fusiliers` | Cushing, Fifer's Companion No. 1, Salem 1805 | https://abcnotation.com/tunePage?a=tunearch.org/wiki/York_Fusileers_(The).no-ext/0001 |
| Road to Boston | `road-to-boston` | Robinson, Massachusetts Collection of Martial Musick, Exeter 1820, p. 63 (scan page 64) | https://archive.org/details/massachusettscol00exet/page/64/mode/2up (page scan read: title, 2/4, D, two 8-bar strains) |
| Success to the Campaign | `success-to-the-campaign` | Treat, Gamut for the Fifes, 1779, p. 9 | https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/book/JohnTreat/GftF/102_Success_to_the_Campaign/0000 |
| Morelli's Lesson | `morellis-lesson` | Nixon/Long copybook, c. 1776–78, p. 91 | https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/Vintage/march/Morellis_Lesson-G-36-4/0000 |
| To Arms (The General Toast) | `the-general-toast` | Straight, Twenty Four Favourite Dances for 1779, p. 2 | https://trillian.mit.edu/~jc/music/book/DftY/1779/Straight/04_General_Toast.abc |
| God Save the King | `god-save-the-king` | Treat, Gamut for the Fifes, 1779, p. 14 | https://trillian.mit.edu/~jc/music/book/JohnTreat/GftF/141_God_Save_the_King.abc |
| La Marseillaise | `la-marseillaise` | Rouget de Lisle, Paris: Bignon 1792 | https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1891 |
| British Grenadiers | `british-grenadiers` | Kerr, Merry Melodies vol. 3, c. 1880, p. 42 | https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/book/Kerr/MM3-V1/0749 |

Source not verified, left out:

- Wilhelmus: mixed meter; needs meter changes in the song model. The 1626 source (Valerius, Bl. 46, ESAC A0409B) mixes 3- and 4-beat bars.
- The Reveille: the game's tune is not identified. Searched abcnotation.com for "reveille" and "first camp". The hits are 19th-century camp duty calls with no link to the game.
- Love Forever ("Washington Forever"): no transcription found. Searched abcnotation.com for "love forever" and "washington forever".
- Marcha Real: no old-source transcription found. Searched abcnotation.com for "marcha real" and "marcha granadera". IMSLP scans need a disclaimer cookie to download, and that download was not done.
- Gamut for the Fifes scan (https://archive.org/details/GamutFortheFifes) opened at one page (n10). The pages for p. 9 and p. 14 were not found in that scan, so those two songs rest on Chambers' transcription.

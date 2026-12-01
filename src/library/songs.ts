import { parseMelody } from '../song/notation';
import type { Song, TimeSig } from '../song/types';

// Built-in library: public-domain melodies only.
// The first 19 songs are transcribed from photos of the children's own sheet music, so the
// melody matches the version they play. Written pitch for soprano recorder, key as on the sheet.
// Repeats are played once (A A B B form, first/second endings as printed).
// The next 5 songs are well-known Swedish public-domain songs written from memory.
// The marches and the Path songs at the end come from public-domain books, each with a LIBRARY_SOURCES entry.

type Spec = {
  id: string;
  title: string;
  bpm: number;
  timeSig: TimeSig;
  keySig: number;
  pickupBeats?: number;
  tags?: string[];
  melody: string;
};

function song(s: Spec): Song {
  return {
    id: s.id,
    title: s.title,
    bpm: s.bpm,
    // Snap onsets to the 1/12 lattice: summing triplet lengths drifts by float error.
    notes: parseMelody(s.melody).map((n) => ({ ...n, beat: Math.round(n.beat * 12) / 12 })),
    timeSig: s.timeSig,
    pickupBeats: s.pickupBeats ?? 0,
    keySig: s.keySig,
    source: 'library',
    libraryId: s.id,
    ...(s.tags ? { tags: s.tags } : {}),
    createdAt: 0,
  };
}

const twice = (s: string) => `${s} | ${s}`;

// ---------- From the sheets ----------

const jingleBells = song({
  id: 'jingle-bells',
  title: 'Jingle Bells',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    B4:1 B4:1 B4:2 | B4:1 B4:1 B4:2 | B4:1 D5:1 G4:1 A4:1 | B4:4 |
    C5:1 C5:1 C5:1 C5:1 | C5:1 B4:1 B4:1 B4:1 | B4:1 A4:1 A4:1 B4:1 | A4:2 D5:2 |
    B4:1 B4:1 B4:2 | B4:1 B4:1 B4:2 | B4:1 D5:1 G4:1 A4:1 | B4:4 |
    C5:1 C5:1 C5:1 C5:1 | C5:1 B4:1 B4:1 B4:1 | D5:1 D5:1 C5:1 A4:1 | G4:4`,
});

const nuTandas = song({
  id: 'nu-tandas-tusen-juleljus',
  title: 'Nu tändas tusen juleljus',
  bpm: 90,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  // Emmy Köhler, first print Korsblomman 1899 (public domain scan, rhythm):
  // https://commons.wikimedia.org/wiki/File:Nu_t%C3%A4ndas_tusen_juleljus_(Korsblomman_1899).jpg
  // Pitches from the CC0 setting https://commons.wikimedia.org/wiki/File:Nu_t%C3%A4ndas_tusen_juleljus.mid
  melody: `
    D4:1 | B4:1 B4:1 A4:1 A4:1 | G4:1 E4:1 D4:1.5 D4:0.5 | E4:1 E4:1 A4:1 F#4:1 | D4:3 D4:1 |
    D5:1 D5:1 C5:1 C5:1 | B4:1 G4:1 E4:1.5 E4:0.5 | F#4:1 F#4:1 A4:1 A4:1 | G4:3`,
});

// Voice 1 of the canon: the three lines sung once in order.
const varTupp = song({
  id: 'var-tupp-ar-dod',
  title: 'Vår tupp är död',
  bpm: 90,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:0.5 G4:0.25 A4:0.25 B4:0.5 G4:0.5 A4:0.5 F#4:0.5 G4:1 |
    B4:0.5 B4:0.25 C5:0.25 D5:0.5 B4:0.5 C5:0.5 A4:0.5 B4:1 |
    D5:0.25 D5:0.25 D5:0.25 D5:0.25 D5:0.25 D5:0.25 E5:0.25 D5:0.25 C5:0.5 D5:0.25 C5:0.25 B4:1 |
    B4:0.25 B4:0.25 B4:0.25 B4:0.25 B4:0.25 B4:0.25 C5:0.25 B4:0.25 A4:0.5 B4:0.25 A4:0.25 G4:1 |
    G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 D4:0.5 D4:0.25 D4:0.25 G4:1 |
    G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 G4:0.25 D4:0.5 D4:0.25 D4:0.25 G4:1`,
});

// Bars 1-5 are motion-blurred on the photo; pitches cross-checked against the
// children's pencilled note names. Bars 6-9 are clear.
const utiAStart = 'G4:1 A4:1 B4:0.5 C5:0.5 | D5:1 D5:1 D5:0.5 E5:0.5 | D5:1 B4:1 C5:1';
const utiB = 'A4:1 C5:1 B4:1 | A4:1 B4:1 A4:1 | G4:1 B4:1 A4:1';
const utiGronaLunden = song({
  id: 'uti-grona-lunden',
  title: 'Uti gröna lunden',
  bpm: 130,
  timeSig: [3, 4],
  keySig: 1,
  melody: `
    ${utiAStart} | D5:3 | ${utiAStart} | D5:2 D5:1 |
    ${utiB} | G4:2 D5:1 | ${utiB} | G4:3`,
});

const ulvA = 'C5:1 B4:0.5 C5:0.5 A4:1 B4:1 | G4:1 A4:1 A4:1 A4:1 | C5:1 B4:0.5 C5:0.5 A4:1 B4:1 | G4:1 A4:1 A4:2';
const ulvB = `A4:1 B4:1 C5:1 C5:0.5 C5:0.5 | C5:1 D5:1 B4:2 | C5:1 C5:0.5 C5:0.5 A4:1 A4:1 | B4:1 B4:1 G4:1 E4:1 |
  A4:1 B4:1 C5:1 C5:0.5 C5:0.5 | C5:1 D5:1 B4:2 | C5:1 B4:0.5 C5:0.5 A4:1 B4:1 | G4:1 A4:1 A4:2`;
const ulvRavOchHare = song({
  id: 'ulv-rav-och-hare',
  title: 'Ulv, räv och hare',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 0,
  melody: `${twice(ulvA)} | ${twice(ulvB)}`,
});

const vindenA = 'D4:1 G4:1 E4:1 F#4:0.5 G4:0.5 | A4:1 A4:0.5 B4:0.5 A4:1 B4:1 | D4:1 G4:1 E4:0.5 F#4:0.5 G4:1 | A4:1.5 G4:0.5 G4:2';
const vindenB = `
  B4:0.5 B4:0.5 A4:0.5 G4:0.5 A4:1 A4:1 | B4:0.5 B4:0.5 A4:0.5 G4:0.5 A4:1 B4:1 |
  C5:0.5 B4:0.5 A4:0.5 G4:0.5 A4:1 A4:1 | C5:0.5 B4:0.5 A4:0.5 G4:0.5 A4:1 A4:1 |
  B4:0.5 A4:0.5 G4:1 C5:0.5 B4:0.5 A4:1 | C5:0.5 B4:0.5 A4:0.5 G4:0.5 A4:2`;
// A A B, then D.C. al Fine (A once more).
const vindenGarITraden = song({
  id: 'vinden-gar-i-traden',
  title: 'Vinden går i träden',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `${twice(vindenA)} | ${vindenB} | ${vindenA}`,
});

const gronA = 'B4:1 B4:1 B4:1 C5:0.5 B4:0.5 | A4:1 A4:1 A4:1 B4:1 | C5:1 B4:0.5 A4:0.5 B4:1 A4:0.5 G4:0.5';
const nuGronskarDet = song({
  id: 'nu-gronskar-det',
  title: 'Nu grönskar det',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    G4:0.5 A4:0.5 | ${gronA} | G4:3 G4:0.5 A4:0.5 | ${gronA} | G4:3 r:1 |
    G4:2 G4:1 G4:1 | G4:2 G4:1 G4:1 | G4:2 G4:1 G4:1 | F#4:3 r:1 |
    B4:1 B4:1 B4:1 B4:1 | A4:1 A4:1 A4:1 B4:1 | C5:1 B4:0.5 A4:0.5 B4:1 A4:0.5 G4:0.5 | G4:3`,
});

const skyeA = `D4:1.5 E4:0.5 D4:1 | G4:2 G4:1 | A4:1.5 B4:0.5 A4:1 | D5:3 |
  B4:1.5 A4:0.5 B4:1 | E4:2 E4:1 | D4:6`;
const skyeB = `B4:1 A4:1 B4:1 | B4:3 | A4:1 E4:1 A4:1 | A4:3 |
  G4:1 E4:1 G4:1 | G4:2 F#4:1 | E4:6`;
const skyeBoatSong = song({
  id: 'skye-boat-song',
  title: 'Skye Boat Song',
  bpm: 100,
  timeSig: [3, 4],
  keySig: 1,
  melody: `${twice(skyeA)} | ${twice(skyeB)}`,
});

const frenchBranle = song({
  id: 'french-branle',
  title: 'French Branle',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    B4:1 B4:1 B4:1 A4:0.5 B4:0.5 | C5:1 B4:1 A4:2 | A4:1 A4:1 A4:1 G4:0.5 A4:0.5 | B4:1 A4:1 B4:1 G4:1 |
    B4:1 B4:1 B4:1 A4:0.5 B4:0.5 | C5:1 B4:1 A4:2 | D5:1 D5:1 D5:1 C5:0.5 D5:0.5 | B4:1 A4:1 G4:2`,
});

// The photo is out of focus; pitches read from the shape of the line and the
// children's pencilled sharps (F#). Low confidence.
const koral300 = song({
  id: '300-arig-koral',
  title: '300-årig koral',
  bpm: 80,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:1 A4:1 A4:1 A4:1 | G4:1 G4:1 F#4:2 | G4:1 A4:1 B4:1 B4:1 | A4:1 A4:1 G4:2 |
    F#4:1 G4:1 A4:1 F#4:1 | G4:1 A4:1 B4:2 | G4:1 G4:1 F#4:1 G4:1 | F#4:1 F#4:1 E4:2`,
});

const farandoleA = `
  B4:1 G4:0.5 B4:1 D5:0.5 | D5:0.5 C5:0.5 B4:0.5 A4:1 A4:0.5 |
  B4:1 G4:0.5 B4:1 D5:0.5 | E5:0.5 D5:0.5 C5:0.5 B4:1.5 |
  B4:1 G4:0.5 G4:1 D5:0.5 | D5:0.5 C5:0.5 B4:0.5 A4:1 A4:0.5 |
  B4:1 G4:0.5 G4:1 D5:0.5 | D5:0.5 C5:0.5 B4:0.5 A4:1.5`;
const farandoleB = `
  B4:1 G4:0.5 D4:1 D4:0.5 | D4:0.5 F#4:0.5 G4:0.5 A4:1 A4:0.5 |
  B4:1 G4:0.5 D4:1 D4:0.5 | D4:0.5 F#4:0.5 G4:0.5 A4:1.5`;
const farandole = song({
  id: 'farandole',
  title: 'Farandole',
  bpm: 105,
  timeSig: [6, 8],
  keySig: 1,
  melody: `${twice(farandoleA)} | ${twice(farandoleB)}`,
});

const traA = 'B4:1 B4:0.5 A4:1 C5:0.5 | B4:1 G4:0.5 E4:1.5 | G4:0.5 F#4:0.5 E4:0.5 F#4:1 G4:0.5 | F#4:1.5 F#4:1.5';
const traB = 'E4:1 F#4:0.5 G4:1 G4:0.5 | F#4:1 E4:0.5 D4:1.5 | E4:1 F#4:0.5 G4:1 G4:0.5 | F#4:1 F#4:0.5 E4:1.5';
// Sheet marks dotted quarter = 112, which is 168 quarter beats per minute.
const traPaNalen = song({
  id: 'tra-pa-nalen',
  title: 'Trä på nålen',
  bpm: 168,
  timeSig: [6, 8],
  keySig: 1,
  melody: `${twice(traA)} | ${twice(traB)}`,
});

const jungfruA = `E4:2 D4:1 | E4:1 E4:1 D4:1 | G4:2 F#4:1 | G4:1 A4:1 D5:1 |
  D5:2 C5:1 | B4:1.5 A4:0.5 G4:1 | A4:2 B4:1`;
const jungfruB = `B4:1 B4:1 B4:1 | D5:1 D5:1 B4:1 | B4:1.5 A4:0.5 G4:1 | A4:2 G4:1 |
  B4:1.5 A4:0.5 G4:1 | D4:1 E4:1 F#4:1 | G4:2 F#4:1`;
const detStodEnJungfru = song({
  id: 'det-stod-en-jungfru',
  title: 'Det stod en jungfru',
  bpm: 100,
  timeSig: [3, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `D4:1 | ${jungfruA} | G4:2 D4:1 | ${jungfruA} | G4:2 D5:1 |
    ${jungfruB} | E4:2 B4:1 | ${jungfruB} | E4:3`,
});

const blomA = 'B4:1 A4:1 G4:1 F#4:1 | G4:2 G4:1 B4:1 | D5:1 D5:1 C5:1 C5:1 | B4:3 D5:1';
const denBlomstertid = song({
  id: 'den-blomstertid-nu-kommer',
  title: 'Den blomstertid nu kommer',
  bpm: 90,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    B4:1 | ${blomA} | ${blomA} |
    E5:1 D5:1 C5:1 B4:1 | A4:2 A4:1 B4:1 | C5:1 C5:1 B4:1 B4:1 | A4:3 A4:1 |
    B4:1 A4:1 G4:1 F#4:1 | E4:2 E4:1 D4:1 | E4:1 G4:1 G4:1 F#4:1 | G4:3`,
});

const evA1 = `G4:0.5 B4:0.5 A4:0.5 G4:0.5 A4:1 | A4:0.5 C5:0.5 B4:0.5 A4:0.5 B4:1 |
  C5:0.5 E5:0.5 D5:0.5 B4:0.5 A4:0.5 G4:0.5`;
const evA = `${evA1} | A4:1 D4:1 D4:1 | ${evA1} | A4:0.5 G4:0.25 F#4:0.25 G4:2`;
const evB = `D5:0.75 D5:0.25 D5:0.5 D5:0.5 E5:0.5 D5:0.5 | D5:0.75 D5:0.25 D5:0.5 D5:0.5 E5:0.5 D5:0.5 |
  D5:0.75 D5:0.25 E5:0.5 D5:0.5 C5:0.5 B4:0.5 | A4:1 D4:1 D4:1`;
const evighetspolskan = song({
  id: 'evighetspolskan',
  title: 'Evighetspolskan',
  bpm: 110,
  timeSig: [3, 4],
  keySig: 1,
  melody: `${twice(evA)} | ${twice(evB)}`,
});

// The photo is blurred; read from the shape of the line and the chord symbols.
// B natural in bar 1 is printed with a natural sign. Low confidence, bars 5-8 lowest.
const klingB = `D5:0.5 D5:0.5 D5:0.5 A4:0.5 C5:0.5 C5:0.5 C5:0.5 D5:0.5 | E5:0.5 E5:0.5 D5:0.5 D5:0.5 C5:1 C5:1 |
  C5:0.5 C5:0.5 D5:0.5 A4:0.5 D5:0.5 D5:0.5 E5:0.5 F5:0.5 | E5:0.5 D5:0.5 D5:0.5 C5:0.5 D5:1 D5:1`;
const klingKlang = song({
  id: 'kling-klang',
  title: 'Kling Klang',
  bpm: 100,
  timeSig: [4, 4],
  keySig: -1,
  melody: `
    D5:1 D5:1 A4:0.5 A4:0.5 A4:0.75 B4:0.25 | C5:0.5 C5:0.5 C5:0.5 D5:0.5 A4:1 A4:1 |
    G4:0.5 G4:0.5 G4:0.75 D4:0.25 A4:0.5 A4:0.5 A4:0.75 C5:0.25 | D5:0.5 C5:0.5 C5:0.5 A4:0.5 D4:1 D4:1 |
    ${twice(klingB)}`,
});

const fairyBar = (end: string) => `
  B4:1 B4:0.5 G4:0.5 B4:1 B4:0.5 G4:0.5 | B4:1 B4:0.5 G4:0.5 F#4:0.5 G4:0.5 A4:0.5 B4:0.5 |
  B4:1 B4:0.5 G4:0.5 C5:0.5 B4:0.5 A4:0.5 G4:0.5 | ${end}`;
const fairyB = (end: string) => `
  D5:1 D5:0.5 B4:0.5 E5:1 E5:0.5 D5:0.5 | C5:1 C5:0.5 A4:0.5 D5:1 D5:0.5 C5:0.5 |
  B4:1 B4:0.5 G4:0.5 C5:0.5 B4:0.5 A4:0.5 G4:0.5 | ${end}`;
const runUp = 'F#4:0.5 D4:0.5 E4:0.5 F#4:0.5 G4:0.5 A4:0.5 B4:0.5 C5:0.5';
const fairyDance = song({
  id: 'fairy-dance',
  title: 'Fairy Dance',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `${fairyBar(runUp)} | ${fairyBar(runUp)} | ${fairyB(runUp)} |
    ${fairyB('F#4:0.5 D4:0.5 E4:0.5 F#4:0.5 G4:2')}`,
});

const langPhrase = 'A4:1 A4:0.5 C5:0.5 B4:0.5 A4:0.5';
const langdans = song({
  id: 'langdans-fran-skane',
  title: 'Långdans från Skåne',
  bpm: 110,
  timeSig: [3, 4],
  keySig: 0,
  melody: `
    ${langPhrase} | C5:1 C5:0.5 C5:0.5 B4:0.5 A4:0.5 | ${langPhrase} | G4:1 A4:2 |
    ${langPhrase} | B4:1 B4:0.5 D5:0.5 C5:0.5 B4:0.5 | ${langPhrase} | G4:1 A4:2 |
    E5:1 C5:0.5 E5:0.5 C5:0.5 E5:0.5 | D5:1 B4:0.5 D5:0.5 B4:0.5 D5:0.5 |
    E5:1 C5:0.5 E5:0.5 C5:0.5 E5:0.5 | D5:1 B4:2 |
    ${langPhrase} | B4:1 B4:0.5 D5:0.5 C5:0.5 B4:0.5 | ${langPhrase} | G4:1 A4:2`,
});

const vysA = 'E4:0.5 F#4:0.5 G4:0.5 A4:0.5 | B4:0.5 B4:0.5 B4:1 | D5:0.5 C5:0.5 B4:0.5 A4:0.5 | B4:1 B4:1';
const vysjnij = song({
  id: 'vysjnij-volotjok',
  title: 'Vysjnij Volotjok',
  bpm: 100,
  timeSig: [2, 4],
  keySig: 1,
  melody: `${twice(vysA)} |
    D5:0.5 B4:0.5 C5:0.5 D5:0.5 | E5:0.5 D5:0.5 D5:0.5 E5:0.5 | B4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4:1 B4:1 |
    C5:0.5 A4:0.5 A4:0.5 B4:0.5 | G4:0.5 E4:0.5 E4:0.5 E4:0.5 | A4:0.5 G4:0.5 G4:0.5 F#4:0.5 | E4:1`,
});

// ---------- From memory ----------

const blinka = song({
  id: 'blinka-lilla-stjarna',
  title: 'Blinka lilla stjärna',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:1 G4:1 D5:1 D5:1 | E5:1 E5:1 D5:2 | C5:1 C5:1 B4:1 B4:1 | A4:1 A4:1 G4:2 |
    D5:1 D5:1 C5:1 C5:1 | B4:1 B4:1 A4:2 | D5:1 D5:1 C5:1 C5:1 | B4:1 B4:1 A4:2 |
    G4:1 G4:1 D5:1 D5:1 | E5:1 E5:1 D5:2 | C5:1 C5:1 B4:1 B4:1 | A4:1 A4:1 G4:2`,
});

const broderJakob = song({
  id: 'broder-jakob',
  title: 'Broder Jakob',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:1 A4:1 B4:1 G4:1 | G4:1 A4:1 B4:1 G4:1 | B4:1 C5:1 D5:2 | B4:1 C5:1 D5:2 |
    D5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:1 G4:1 | D5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:1 G4:1 |
    G4:1 D4:1 G4:2 | G4:1 D4:1 G4:2`,
});

const gubbenNoak = song({
  id: 'gubben-noak',
  title: 'Gubben Noak',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:1 G4:1 G4:1 B4:1 | A4:1 A4:1 A4:1 C5:1 | B4:1 B4:1 A4:1 A4:1 | G4:4 |
    B4:1 B4:1 B4:1 B4:1 | D5:1 D5:1 C5:1 B4:1 | C5:1 C5:1 C5:1 C5:1 | E5:1 E5:1 D5:1 C5:1 |
    B4:1 C5:1 D5:1 B4:1 | A4:1 B4:1 C5:1 A4:1 | G4:1 B4:1 A4:1 D4:1 | G4:4`,
});

const baVers = 'G4:1 G4:1 D5:1 D5:1 | E5:0.5 E5:0.5 E5:0.5 E5:0.5 D5:2 | C5:1 C5:1 B4:1 B4:1 | A4:1 A4:1 G4:2';
const baBaVitaLamm = song({
  id: 'ba-ba-vita-lamm',
  title: 'Bä bä vita lamm',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `${baVers} |
    D5:1 D5:0.5 D5:0.5 C5:1 C5:1 | B4:1 B4:0.5 B4:0.5 A4:2 |
    D5:1 D5:0.5 D5:0.5 C5:0.5 C5:0.5 C5:1 | B4:0.5 B4:0.5 B4:0.5 B4:0.5 A4:2 | ${baVers}`,
});

const imseVimse = song({
  id: 'imse-vimse-spindel',
  title: 'Imse vimse spindel',
  bpm: 100,
  timeSig: [6, 8],
  keySig: 1,
  pickupBeats: 0.5,
  melody: `
    D4:0.5 | G4:1 G4:0.5 G4:1 A4:0.5 | B4:1.5 B4:1 B4:0.5 | A4:1 G4:0.5 A4:1 B4:0.5 | G4:3 |
    B4:1.5 B4:1 C5:0.5 | D5:3 | C5:1 B4:0.5 C5:1 D5:0.5 | B4:3 |
    G4:1.5 G4:1 A4:0.5 | B4:1.5 B4:1 B4:0.5 | A4:1 G4:0.5 A4:1 B4:0.5 | G4:1.5 D4:1 D4:0.5 |
    G4:1 G4:0.5 G4:1 A4:0.5 | B4:1.5 B4:1 B4:0.5 | A4:1 G4:0.5 A4:1 B4:0.5 | G4:3`,
});

// ---------- Marches and period tunes from Colonization (1994) ----------
// Transcribed from public-domain books, never from the game. Each song names its source
// below and in LIBRARY_SOURCES. Repeats are played as marked.

// Source: https://abcnotation.com/tunePage?a=tunearch.org/wiki/York_Fusileers_(The).no-ext/0001
// Cushing, The Fifer's Companion No. 1, Salem 1805 (ABC by A. Kuntz, Fiddler's Companion), page not given. Key as printed (D). All four strains, each played twice as marked.
const yorkFusiliers = song({
  id: 'york-fusiliers',
  tags: ['march'],
  title: 'York Fusiliers',
  bpm: 100,
  timeSig: [2, 4],
  keySig: 2,
  melody: `
    D4:1 F#4:0.5 A4:0.5 | D5:0.5 E5:0.25 F#5:0.25 G5:0.5 E5:0.5 | F#5:0.5 D5:0.5 C#5:0.5 D5:0.5 | E5:0.25 D5:0.25 C#5:0.25 B4:0.25 A4:0.25 G4:0.25 F#4:0.25 E4:0.25 |
    D4:1 F#4:0.5 A4:0.5 | D5:0.5 E5:0.25 F#5:0.25 G5:0.5 E5:0.5 | F#5:0.5 D5:0.5 C#5:0.25 D5:0.25 E5:0.25 C#5:0.25 | D5:2 |
    D4:1 F#4:0.5 A4:0.5 | D5:0.5 E5:0.25 F#5:0.25 G5:0.5 E5:0.5 | F#5:0.5 D5:0.5 C#5:0.5 D5:0.5 | E5:0.25 D5:0.25 C#5:0.25 B4:0.25 A4:0.25 G4:0.25 F#4:0.25 E4:0.25 |
    D4:1 F#4:0.5 A4:0.5 | D5:0.5 E5:0.25 F#5:0.25 G5:0.5 E5:0.5 | F#5:0.5 D5:0.5 C#5:0.25 D5:0.25 E5:0.25 C#5:0.25 | D5:2 |
    F#5:0.5 E5:0.5 E5:1 | F#5:0.5 A5:0.5 A5:1 | F#5:0.5 A5:0.5 F#5:0.5 D5:0.5 | E5:0.25 D5:0.25 C#5:0.25 B4:0.25 A4:0.25 B4:0.25 C#5:0.25 D5:0.25 |
    F#5:0.5 E5:0.5 E5:1 | F#5:0.5 A5:0.5 A5:1 | F#5:0.5 A5:0.5 F#5:0.5 D5:0.5 | E5:2 |
    F#5:0.5 E5:0.5 E5:1 | F#5:0.5 A5:0.5 A5:1 | F#5:0.5 A5:0.5 F#5:0.5 D5:0.5 | E5:0.25 D5:0.25 C#5:0.25 B4:0.25 A4:0.25 B4:0.25 C#5:0.25 D5:0.25 |
    F#5:0.5 E5:0.5 E5:1 | F#5:0.5 A5:0.5 A5:1 | F#5:0.5 A5:0.5 F#5:0.5 D5:0.5 | E5:2 |
    D4:0.5 A4:0.5 A4:1 | D4:0.5 B4:0.5 B4:1 | A4:0.5 B4:0.5 A4:0.25 G4:0.25 F#4:0.25 E4:0.25 | D4:0.5 D5:0.5 C#5:0.5 D5:0.5 |
    D4:0.5 A4:0.5 A4:1 | D4:0.5 B4:0.5 B4:1 | A4:0.5 B4:0.5 A4:0.25 G4:0.25 F#4:0.25 E4:0.25 | E4:1 D4:1 |
    D4:0.5 A4:0.5 A4:1 | D4:0.5 B4:0.5 B4:1 | A4:0.5 B4:0.5 A4:0.25 G4:0.25 F#4:0.25 E4:0.25 | D4:0.5 D5:0.5 C#5:0.5 D5:0.5 |
    D4:0.5 A4:0.5 A4:1 | D4:0.5 B4:0.5 B4:1 | A4:0.5 B4:0.5 A4:0.25 G4:0.25 F#4:0.25 E4:0.25 | E4:1 D4:1 |
    A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | B4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4:0.25 D4:0.25 E4:0.25 F#4:0.25 E4:1 |
    A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | B4:0.5 G5:0.5 F#5:0.25 D5:0.25 E5:0.25 C#5:0.25 | D5:2 |
    A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | B4:0.5 A4:0.5 G4:0.5 F#4:0.5 | E4:0.25 D4:0.25 E4:0.25 F#4:0.25 E4:1 |
    A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | B4:0.5 G5:0.5 F#5:0.25 D5:0.25 E5:0.25 C#5:0.25 | D5:2`,
});

// Source: https://archive.org/details/massachusettscol00exet/page/64/mode/2up
// A. Robinson Jr., Massachusetts Collection of Martial Musick, Exeter 1820 (ABC by A. Kuntz, tunearch.org), p. 63, "Boston March". Key as printed (D). First fife part only. Page scan opened: title, 2/4, two sharps and two repeated 8-bar strains match the ABC.
const roadToBoston = song({
  id: 'road-to-boston',
  tags: ['march'],
  title: 'Road to Boston',
  bpm: 100,
  timeSig: [2, 4],
  keySig: 2,
  melody: `
    F#5:1 F#5:0.5 E5:0.25 F#5:0.25 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 | D5:0.5 A4:0.5 F#4:0.5 A4:0.5 |
    F#5:1 F#5:0.5 E5:0.25 F#5:0.25 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 | D5:1 D5:1 |
    F#5:1 F#5:0.5 E5:0.25 F#5:0.25 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 | D5:0.5 A4:0.5 F#4:0.5 A4:0.5 |
    F#5:1 F#5:0.5 E5:0.25 F#5:0.25 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 | D5:1 D5:1 |
    A5:1 A5:0.5 G5:0.25 A5:0.25 | B5:0.5 A5:0.5 G5:0.5 F#5:0.5 | G5:1 G5:0.5 F#5:0.25 G5:0.25 | A5:0.5 G5:0.5 F#5:0.5 E5:0.5 |
    F#5:1 F#5:0.5 E5:0.25 F#5:0.25 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 | D5:1 D5:1 |
    A5:1 A5:0.5 G5:0.25 A5:0.25 | B5:0.5 A5:0.5 G5:0.5 F#5:0.5 | G5:1 G5:0.5 F#5:0.25 G5:0.25 | A5:0.5 G5:0.5 F#5:0.5 E5:0.5 |
    F#5:1 F#5:0.5 E5:0.25 F#5:0.25 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | C#5:0.5 D5:0.5 E5:0.5 F#5:0.5 | D5:1 D5:1`,
});

// Source: https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/book/JohnTreat/GftF/102_Success_to_the_Campaign/0000
// John Treat, Gamut for the Fifes, 1779 (ABC by John Chambers, trillian.mit.edu, 2017), p. 9 #2. Key as printed (G). Chambers copied the missing first note of strain 2 (d) from bar 11.
const successToTheCampaign = song({
  id: 'success-to-the-campaign',
  title: 'Success to the Campaign',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:1 G4:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 | B4:0.5 G4:0.5 B4:0.5 D5:0.5 G5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 | C5:0.5 B4:0.5 A4:0.5 G4:0.5 G4:0.5 F#4:0.5 E4:0.5 D4:0.5 |
    G4:1 G4:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 | B4:0.5 G4:0.5 B4:0.5 D5:0.5 G5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 | A5:0.5 F#5:0.5 E5:1 D5:2 |
    G4:1 G4:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 | B4:0.5 G4:0.5 B4:0.5 D5:0.5 G5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 | C5:0.5 B4:0.5 A4:0.5 G4:0.5 G4:0.5 F#4:0.5 E4:0.5 D4:0.5 |
    G4:1 G4:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 | B4:0.5 G4:0.5 B4:0.5 D5:0.5 G5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 | A5:0.5 F#5:0.5 E5:1 D5:2 |
    D5:1.5 F#5:0.5 E5:1 D5:1 | C5:1 B4:1 C5:1 A4:1 | C5:1.5 E5:0.5 D5:1 C5:1 | B4:1 A4:1 B4:1 G4:1 |
    G4:1 G4:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 | B4:0.5 G4:0.5 B4:0.5 D5:0.5 G5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 | B4:1 A4:1 G4:2 |
    D5:1.5 F#5:0.5 E5:1 D5:1 | C5:1 B4:1 C5:1 A4:1 | C5:1.5 E5:0.5 D5:1 C5:1 | B4:1 A4:1 B4:1 G4:1 |
    G4:1 G4:0.5 B4:0.5 A4:1 A4:0.5 C5:0.5 | B4:0.5 G4:0.5 B4:0.5 D5:0.5 G5:2 | G5:0.5 F#5:0.5 E5:0.5 D5:0.5 E5:0.5 F#5:0.5 G5:1 | B4:1 A4:1 G4:2`,
});

// Source: https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/Vintage/march/Morellis_Lesson-G-36-4/0000
// Thomas Nixon Jr. / Joseph Long copybook, c. 1776-78 (ABC by A. Kuntz, Fiddler's Companion), p. 91. Key as printed (G). Cut time written as 4/4.
const morellisLesson = song({
  id: 'morellis-lesson',
  title: 'Morelli\'s Lesson',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    D4:1 | G4:1 G4:0.5 G4:0.5 G4:0.5 B4:0.5 A4:0.5 C5:0.5 | B4:1 B4:0.5 B4:0.5 B4:0.5 D5:0.5 C5:0.5 E5:0.5 | D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 |
    G4:1 G4:0.5 G4:0.5 G4:1 D5:0.5 B4:0.5 | G4:1 G4:0.5 G4:0.5 G4:0.5 B4:0.5 A4:0.5 C5:0.5 | B4:1 B4:0.5 B4:0.5 B4:0.5 E5:0.5 C5:0.5 E5:0.5 | D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 |
    G4:1 G4:0.75 G4:0.25 G4:1 | D4:1 | G4:1 G4:0.5 G4:0.5 G4:0.5 B4:0.5 A4:0.5 C5:0.5 | B4:1 B4:0.5 B4:0.5 B4:0.5 D5:0.5 C5:0.5 E5:0.5 |
    D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:1 G4:0.5 G4:0.5 G4:1 D5:0.5 B4:0.5 | G4:1 G4:0.5 G4:0.5 G4:0.5 B4:0.5 A4:0.5 C5:0.5 | B4:1 B4:0.5 B4:0.5 B4:0.5 E5:0.5 C5:0.5 E5:0.5 |
    D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:1 G4:0.75 G4:0.25 G4:1 | B4:0.5 C5:0.5 | D5:1 D5:0.5 D5:0.5 D5:0.5 G5:0.5 F#5:0.5 E5:0.5 |
    D5:1 D5:0.5 D5:0.5 D5:1 B4:0.5 C5:0.5 | D5:0.5 B4:0.5 G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 B4:0.5 | C5:0.5 A4:0.5 F#4:0.5 A4:0.5 C5:0.5 A4:0.5 F#4:0.5 A4:0.5 | B4:0.5 G4:0.5 E4:0.5 G4:0.5 B4:0.5 G4:0.5 E4:0.5 G4:0.5 |
    A4:1 A4:0.5 A4:0.5 A4:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:1 G4:0.5 G4:0.5 G4:0.5 B4:0.5 A4:0.5 C5:0.5 | B4:1 B4:0.5 B4:0.5 B4:0.5 D5:0.5 C5:0.5 E5:0.5 | D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 |
    G4:1 G4:0.5 G4:0.5 G4:1 | B4:0.5 C5:0.5 | D5:1 D5:0.5 D5:0.5 D5:0.5 G5:0.5 F#5:0.5 E5:0.5 | D5:1 D5:0.5 D5:0.5 D5:1 B4:0.5 C5:0.5 |
    D5:0.5 B4:0.5 G4:0.5 B4:0.5 D5:0.5 B4:0.5 G4:0.5 B4:0.5 | C5:0.5 A4:0.5 F#4:0.5 A4:0.5 C5:0.5 A4:0.5 F#4:0.5 A4:0.5 | B4:0.5 G4:0.5 E4:0.5 G4:0.5 B4:0.5 G4:0.5 E4:0.5 G4:0.5 | A4:1 A4:0.5 A4:0.5 A4:0.5 C5:0.5 B4:0.5 A4:0.5 |
    G4:1 G4:0.5 G4:0.5 G4:0.5 B4:0.5 A4:0.5 C5:0.5 | B4:1 B4:0.5 B4:0.5 B4:0.5 D5:0.5 C5:0.5 E5:0.5 | D5:0.5 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:1 G4:0.5 G4:0.5 G4:1`,
});

// Source: https://trillian.mit.edu/~jc/music/book/DftY/1779/Straight/04_General_Toast.abc
// Thomas Straight, Twenty Four Favourite Dances for the Year 1779, London 1779 (ABC by John Chambers, 2014), p. 2 #2. Key as printed (G). From Sheridan, The School for Scandal (1777).
const generalToast = song({
  id: 'the-general-toast',
  tags: ['march'],
  title: 'The General Toast (To Arms)',
  bpm: 100,
  timeSig: [6, 8],
  keySig: 1,
  melody: `
    G4:0.75 A4:0.25 G4:0.5 G5:0.5 F#5:0.5 G5:0.5 | E5:0.5 D5:0.5 E5:0.5 D5:1 G4:0.5 | G4:0.75 A4:0.25 G4:0.5 G5:0.5 F#5:0.5 G5:0.5 | E5:1.5 D5:1.5 |
    G4:0.75 A4:0.25 G4:0.5 G5:0.5 F#5:0.5 G5:0.5 | E5:0.5 D5:0.5 E5:0.5 D5:1 B4:0.5 | C5:0.75 D5:0.25 C5:0.5 B4:0.5 C5:0.5 B4:0.5 | A4:1.5 G4:1.5 |
    G4:0.75 A4:0.25 G4:0.5 G5:0.5 F#5:0.5 G5:0.5 | E5:0.5 D5:0.5 E5:0.5 D5:1 G4:0.5 | G4:0.75 A4:0.25 G4:0.5 G5:0.5 F#5:0.5 G5:0.5 | E5:1.5 D5:1.5 |
    G4:0.75 A4:0.25 G4:0.5 G5:0.5 F#5:0.5 G5:0.5 | E5:0.5 D5:0.5 E5:0.5 D5:1 B4:0.5 | C5:0.75 D5:0.25 C5:0.5 B4:0.5 C5:0.5 B4:0.5 | A4:1.5 G4:1.5 |
    B4:0.75 C5:0.25 D5:0.5 D5:1.5 | D5:0.75 C5:0.25 B4:0.5 A4:1 G4:0.5 | B4:0.75 C5:0.25 D5:0.5 D5:0.75 E5:0.25 D5:0.5 | C5:0.75 B4:0.25 A4:0.5 G4:1.5 |
    B4:0.75 C5:0.25 D5:0.5 D5:1.5 | D5:0.75 C5:0.25 B4:0.5 A4:1 G4:0.5 | B4:0.75 C5:0.25 D5:0.5 D5:0.75 G5:0.25 D5:0.5 | C5:0.75 B4:0.25 A4:0.5 G4:1.5 |
    B4:0.75 C5:0.25 D5:0.5 D5:1.5 | D5:0.75 C5:0.25 B4:0.5 A4:1 G4:0.5 | B4:0.75 C5:0.25 D5:0.5 D5:0.75 E5:0.25 D5:0.5 | C5:0.75 B4:0.25 A4:0.5 G4:1.5 |
    B4:0.75 C5:0.25 D5:0.5 D5:1.5 | D5:0.75 C5:0.25 B4:0.5 A4:1 G4:0.5 | B4:0.75 C5:0.25 D5:0.5 D5:0.75 G5:0.25 D5:0.5 | C5:0.75 B4:0.25 A4:0.5 G4:1.5`,
});

// Source: https://trillian.mit.edu/~jc/music/book/JohnTreat/GftF/141_God_Save_the_King.abc
// John Treat, Gamut for the Fifes, 1779 (ABC by John Chambers, 2017; scan https://trillian.mit.edu/~jc/music/book/JohnTreat/GftF/141_God_Save_the_King.abc), p. 14 #1. Key as printed (D). Both strains repeated, as this book marks them.
const godSaveTheKing = song({
  id: 'god-save-the-king',
  title: 'God Save the King',
  bpm: 80,
  timeSig: [3, 4],
  keySig: 2,
  melody: `
    D5:1 D5:1 E5:1 | C#5:1.5 D5:0.5 E5:1 | F#5:1 F#5:1 G5:1 | F#5:1.5 E5:0.5 D5:1 |
    E5:1 D5:1 C#5:1 | D5:3 | D5:1 D5:1 E5:1 | C#5:1.5 D5:0.5 E5:1 |
    F#5:1 F#5:1 G5:1 | F#5:1.5 E5:0.5 D5:1 | E5:1 D5:1 C#5:1 | D5:3 |
    A5:1 A5:1 A5:1 | A5:1.5 G5:0.5 F#5:1 | G5:1 G5:1 G5:1 | G5:1.5 F#5:0.5 E5:1 |
    F#5:1 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | F#5:1.5 G5:0.5 A5:1 | B5:1/3 A5:1/3 G5:1/3 F#5:1 E5:1 | D5:3 |
    A5:1 A5:1 A5:1 | A5:1.5 G5:0.5 F#5:1 | G5:1 G5:1 G5:1 | G5:1.5 F#5:0.5 E5:1 |
    F#5:1 G5:0.5 F#5:0.5 E5:0.5 D5:0.5 | F#5:1.5 G5:0.5 A5:1 | B5:1/3 A5:1/3 G5:1/3 F#5:1 E5:1 | D5:3`,
});

// Source: https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1891
// Rouget de Lisle, Chant de guerre pour l'Armee du Rhin, Paris: Bignon 1792 (Mutopia 1891, typeset by Coyau; scan BnF ark:/12148/cb397916744), voice part, single page. Key as printed (C). Cut time written as 4/4. Two leading rests of the 2-beat pickup dropped, so the pickup is 1.25 beats. Closing 6-bar instrumental rest dropped.
const marseillaise = song({
  id: 'la-marseillaise',
  title: 'La Marseillaise',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 0,
  pickupBeats: 1.25,
  melody: `
    G4:0.25 E4:0.75 G4:0.25 | C5:1 C5:1 D5:1 D5:1 | G5:1.5 F5:0.5 E5:0.5 r:0.25 C5:0.25 E5:0.75 C5:0.25 | A4:1 F5:2 D5:0.75 B4:0.25 |
    C5:2 r:1 C5:0.75 D5:0.25 | E5:1 E5:1 E5:1 F5:0.75 E5:0.25 | E5:1 D5:0.5 r:1.5 D5:0.75 E5:0.25 | F5:1 F5:1 F5:1 G5:0.75 F5:0.25 |
    E5:2 r:1 G5:0.75 G5:0.25 | G5:1 E5:0.75 C5:0.25 G5:1 E5:0.75 C5:0.25 | G4:2 r:0.75 G4:0.25 G4:0.75 G4:0.25 | B4:1.5 D5:0.5 F5:1.5 D5:0.5 |
    D5:0.5 C5:0.5 C5:0.5 r:1.5 Ab4:1 | G4:1 C5:0.75 C5:0.25 C5:1 B4:0.75 C5:0.25 | D5:2 r:1 D5:1 | Eb5:1.5 Eb5:0.5 Eb5:0.5 Eb5:0.5 F5:0.5 G5:0.5 |
    D5:2 r:1 Eb5:0.5 D5:0.5 | C5:1 C5:1 Eb5:1 D5:0.75 C5:0.25 | C5:1 B4:0.5 r:2.25 G5:0.25 | G5:2.5 E5:0.5 C5:0.75 C5:0.25 |
    D5:2 r:1.75 G5:0.25 | G5:2.5 E5:0.5 C5:0.75 C5:0.25 | D5:2 r:1 G4:1 | C5:2 r:1 C5:1 |
    E5:2 r:2 | F5:2 G5:1 A5:1 | B4:2 r:1.75 A5:0.25 | G5:2.5 E5:0.5 F5:0.5 D5:0.5 |
    C5:2`,
});

// Source: https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/book/Kerr/MM3-V1/0749
// James Kerr, Merry Melodies vol. 3, Glasgow c. 1880 (ABC by John Chambers, 2016), p. 42 #380. Key as printed (D). Both strains repeated as marked.
const britishGrenadiers = song({
  id: 'british-grenadiers',
  tags: ['march'],
  title: 'The British Grenadiers (fife)',
  bpm: 100,
  timeSig: [2, 4],
  keySig: 2,
  pickupBeats: 0.5,
  melody: `
    A4:0.5 | D5:0.5 A4:0.5 D5:0.5 E5:0.5 | F#5:0.5 G5:0.25 F#5:0.25 E5:0.5 F#5:0.25 G5:0.25 | A5:0.5 D5:0.5 F#5:0.25 E5:0.25 D5:0.25 C#5:0.25 |
    D5:0.25 D4:0.25 E4:0.25 F#4:0.25 G4:0.25 A4:0.25 B4:0.25 C#5:0.25 | D5:0.5 A4:0.5 D5:0.5 E5:0.5 | F#5:0.5 G5:0.25 F#5:0.25 E5:0.5 F#5:0.25 G5:0.25 | A5:0.5 D5:0.5 F#5:0.25 E5:0.25 D5:0.25 C#5:0.25 |
    D5:1.5 | A4:0.5 | D5:0.5 A4:0.5 D5:0.5 E5:0.5 | F#5:0.5 G5:0.25 F#5:0.25 E5:0.5 F#5:0.25 G5:0.25 |
    A5:0.5 D5:0.5 F#5:0.25 E5:0.25 D5:0.25 C#5:0.25 | D5:0.25 D4:0.25 E4:0.25 F#4:0.25 G4:0.25 A4:0.25 B4:0.25 C#5:0.25 | D5:0.5 A4:0.5 D5:0.5 E5:0.5 | F#5:0.5 G5:0.25 F#5:0.25 E5:0.5 F#5:0.25 G5:0.25 |
    A5:0.5 D5:0.5 F#5:0.25 E5:0.25 D5:0.25 C#5:0.25 | D5:1.5 | F#5:0.5 | A5:0.75 B5:0.25 A5:0.5 G5:0.5 |
    F#5:0.75 G5:0.25 A5:0.5 A5:0.5 | B5:0.5 B5:0.5 A5:0.25 G5:0.25 F#5:0.25 E5:0.25 | D5:1 C#5:0.5 A4:0.5 | D5:0.5 C#5:0.25 D5:0.25 E5:0.5 D5:0.25 E5:0.25 |
    F#5:0.5 E5:0.25 F#5:0.25 G5:0.5 F#5:0.25 G5:0.25 | A5:0.5 D5:0.5 F#5:0.25 E5:0.25 D5:0.25 C#5:0.25 | D5:1.5 | F#5:0.5 |
    A5:0.75 B5:0.25 A5:0.5 G5:0.5 | F#5:0.75 G5:0.25 A5:0.5 A5:0.5 | B5:0.5 B5:0.5 A5:0.25 G5:0.25 F#5:0.25 E5:0.25 | D5:1 C#5:0.5 A4:0.5 |
    D5:0.5 C#5:0.25 D5:0.25 E5:0.5 D5:0.25 E5:0.25 | F#5:0.5 E5:0.25 F#5:0.25 G5:0.5 F#5:0.25 G5:0.25 | A5:0.5 D5:0.5 F#5:0.25 E5:0.25 D5:0.25 C#5:0.25 | D5:1.5`,
});

// ---------- Path songs: public-domain tunes for the Path stations ----------
// Each song names its opened source below and in LIBRARY_SOURCES, and the station stationOf gives it.
// Written soprano pitch. `~` marks a slur printed in the source.

// Source: https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1111
// Felix Horetzky, 60 National Airs of Different Nations No. 21, London: Chappell, n.d. (Boije collection 268; Mutopia 1111, typeset by Stan Sanderson), top voice, bars 1-8.
// Station 1. Transposed down a fourth from C to G. Values doubled: 2/4 in eighths written as 4/4 in quarters (same sound at double bpm).
const auClair = song({
  id: 'au-clair-de-la-lune',
  title: 'Au clair de la lune',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  melody: `
    G4:1 G4:1 G4:1 A4:1 | B4:2 A4:2 | G4:1 B4:1 A4:1 A4:1 | G4:2 r:2 |
    G4:1 G4:1 G4:1 A4:1 | B4:2 A4:2 | G4:1 B4:1 A4:1 A4:1 | G4:2`,
});

// Source: https://archive.org/details/coronationhymns0000eoex_f0r6/page/n281/mode/1up
// E. O. Excell, Coronation Hymns, Chicago: E. O. Excell 1910, No. 282 "Amazing Grace", arr. by E. O. Excell, soprano line.
// Station 8. Key as printed (G). The two slurs printed in the soprano line ("once", "now") are marked with ~.
const amazingGrace = song({
  id: 'amazing-grace',
  title: 'Amazing Grace',
  bpm: 80,
  timeSig: [3, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    D4:1 | G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | G4:2 E4:1 | D4:2 D4:1 |
    G4:2 B4:0.5 G4:0.5 | B4:2 A4:1 | D5:2 B4:1 | D5:1.5 ~B4:0.5 D5:0.5 B4:0.5 |
    G4:2 D4:1 | E4:1.5 ~G4:0.5 G4:0.5 E4:0.5 | D4:2 D4:1 | G4:2 B4:0.5 G4:0.5 |
    B4:2 A4:1 | G4:2`,
});

// Source: https://litsdigital.hamilton.edu/node/98612
// Gumbo Chaff (Elias Howe), The Complete Preceptor for the Banjo, Boston: Oliver Ditson 1851 (Hamilton College scan), p. 4, "O! Susanna" (Foster 1848).
// Station 13. Key as printed (D). Played as printed, no repeats. Bar 8 is printed a dotted quarter; an eighth rest keeps the chorus on the downbeat.
const ohSusanna = song({
  id: 'oh-susanna',
  title: 'Oh! Susanna',
  bpm: 80,
  timeSig: [2, 4],
  keySig: 2,
  pickupBeats: 0.5,
  melody: `
    D5:0.25 E5:0.25 | F#5:0.5 A5:0.5 A5:0.5 B5:0.5 | A5:0.5 F#5:0.5 D5:0.75 E5:0.25 | F#5:0.5 F#5:0.5 E5:0.5 D5:0.5 | E5:1.5 D5:0.25 E5:0.25 |
    F#5:0.5 A5:0.5 A5:0.5 B5:0.5 | A5:0.5 F#5:0.5 D5:0.5 E5:0.5 | F#5:0.5 F#5:0.5 E5:0.5 E5:0.5 | D5:1.5 r:0.5 |
    G5:1 G5:1 | B5:0.5 B5:1 B5:0.5 | A5:0.5 A5:0.5 F#5:0.5 D5:0.5 | E5:1.5 D5:0.25 E5:0.25 |
    F#5:0.5 A5:0.5 A5:0.5 B5:0.5 | A5:0.5 F#5:0.5 D5:0.5 E5:0.5 | F#5:0.5 F#5:0.5 E5:0.5 E5:0.5 | D5:1.5`,
});

// Source: https://archive.org/details/cu31924022492304/page/n151/mode/1up
// J. B. T. Marsh, The Story of the Jubilee Singers; With Their Songs, Boston: Houghton, Mifflin 1881, p. 126, No. 2, soprano line.
// Station 13. Key as printed (F). The chorus only (to Fine); the verse carries alternate rhythms for each stanza. Fermata on "low" played in time.
const swingLow = song({
  id: 'swing-low-sweet-chariot',
  title: 'Swing Low, Sweet Chariot',
  bpm: 60,
  timeSig: [2, 4],
  keySig: -1,
  melody: `
    A4:0.5 F4:1 A4:0.5 | F4:0.75 F4:0.25 D4:0.25 C4:0.75 | F4:0.25 F4:0.25 F4:0.25 F4:0.25 A4:0.25 C5:0.25 C5:0.5 | C5:2 |
    C5:0.5 A4:1 C5:0.5 | F4:0.75 F4:0.25 D4:0.25 C4:0.75 | F4:0.25 F4:0.25 F4:0.25 F4:0.25 A4:0.25 A4:0.25 G4:0.5 | F4:1.5`,
});

// Source: https://archive.org/details/coronationhymns0000eoex_f0r6/page/n263/mode/1up
// E. O. Excell, Coronation Hymns, Chicago: E. O. Excell 1910, No. 252 "Joy to the World" (Watts, Handel), soprano line, scan pages n263-n264.
// Station 13: "And heav'n" puts a quarter on the off-beat (R7). Key as printed (D).
const joyToTheWorld = song({
  id: 'joy-to-the-world',
  title: 'Joy to the World',
  bpm: 72,
  timeSig: [2, 4],
  keySig: 2,
  melody: `
    D5:1 C#5:0.75 B4:0.25 | A4:1.5 G4:0.5 | F#4:1 E4:1 | D4:1.5 A4:0.5 | B4:1.5 B4:0.5 | C#5:1.5 C#5:0.5 | D5:1.5 D5:0.5 | D5:0.5 C#5:0.5 B4:0.5 A4:0.5 |
    A4:0.75 G4:0.25 F#4:0.5 D5:0.5 | D5:0.5 C#5:0.5 B4:0.5 A4:0.5 | A4:0.75 G4:0.25 F#4:0.5 F#4:0.5 | F#4:0.5 F#4:0.5 F#4:0.5 F#4:0.25 G4:0.25 | A4:1.5 G4:0.25 F#4:0.25 |
    E4:0.5 E4:0.5 E4:0.5 E4:0.25 F#4:0.25 | G4:1.5 F#4:0.25 E4:0.25 | D4:0.5 D5:1 B4:0.5 | A4:0.75 G4:0.25 F#4:0.5 G4:0.5 | F#4:1 E4:1 | D4:2`,
});

export type LibrarySource = { url: string; edition: string; page: string; transcribed: string; note?: string };

/** Where each sourced song comes from. `transcribed` is the ISO date of the transcription. */
// The song version in G, the one on the kids' school sheet. Source: Chappell, Popular Music of the
// Olden Time (1859) p. 152, "as played by the band of the Grenadier Guards", melody = top note of each
// chord, cut time read as 4/4. Cross-checked against folktunefinder ABC X:2017 (bars 9-12 agree; its
// decorated bars 13-15 are not used) and the kids' sheet (bars 1-8 and 9-11 agree).
const grenA = 'G4:1 D4:1 G4:1 A4:1 | B4:2 A4:1 B4:0.5 C5:0.5 | D5:1 G4:1 B4:0.5 A4:0.5 G4:0.5 F#4:0.5';
const grenB = 'D5:1.5 E5:0.5 D5:1 C5:1 | B4:1.5 C5:0.5 D5:1 D5:1 | E5:1 E5:1 D5:0.5 C5:0.5 B4:0.5 A4:0.5 | G4:2 F#4:1 D4:0.5 D4:0.5';
const britishGrenadiersSong = song({
  id: 'british-grenadiers-song',
  tags: ['march'],
  title: 'The British Grenadiers (song)',
  bpm: 100,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `D4:1 | ${grenA} | G4:3 D4:1 | ${grenA} | G4:3 B4:0.5 C5:0.5 |
    ${grenB} | ${grenA} | G4:3 B4:0.5 C5:0.5 |
    ${grenB} | ${grenA} | G4:3`,
});

export const LIBRARY_SOURCES: Record<string, LibrarySource> = {
  'british-grenadiers-song': {
    url: 'https://www.traditionalmusic.co.uk/popular-music-olden-times-1/popular-music-of-olden-times1%20-%200252.htm',
    edition: 'William Chappell, Popular Music of the Olden Time, London 1859 (page scan); cross-checked against folktunefinder ABC X:2017',
    page: 'p. 152',
    transcribed: '2026-12-01',
    note: 'Key as printed (G). Verse once, chorus twice ("Repeat the last part in Chorus"). Melody is the top note of each chord.',
  },
  'nu-tandas-tusen-juleljus': {
    url: 'https://commons.wikimedia.org/wiki/File:Nu_t%C3%A4ndas_tusen_juleljus_(Korsblomman_1899).jpg',
    edition: 'Emmy Köhler, "Julsång", first print in Korsblomman 1899 (scan, public domain); pitches checked against the CC0 MIDI setting by Peter Gerloff, https://commons.wikimedia.org/wiki/File:Nu_t%C3%A4ndas_tusen_juleljus.mid',
    page: '194',
    transcribed: '2026-12-01',
    note: 'Key G, 4/4, one-beat pickup. Corrected 2026-12-01: the first transcription had the second half wrong (rund on G, och tusen on C5, strala ock on A F# D).',
  },
  'york-fusiliers': {
    url: 'https://abcnotation.com/tunePage?a=tunearch.org/wiki/York_Fusileers_(The).no-ext/0001',
    edition: 'Cushing, The Fifer\'s Companion No. 1, Salem 1805 (ABC by A. Kuntz, Fiddler\'s Companion)',
    page: 'page not given',
    transcribed: '2026-12-01',
    note: 'Key as printed (D). All four strains, each played twice as marked.',
  },
  'road-to-boston': {
    url: 'https://archive.org/details/massachusettscol00exet/page/64/mode/2up',
    edition: 'A. Robinson Jr., Massachusetts Collection of Martial Musick, Exeter 1820 (ABC by A. Kuntz, tunearch.org)',
    page: 'scan page 64 (printed p. 63), "Boston March"',
    transcribed: '2026-12-01',
    note: 'Key as printed (D). First fife part only. Page scan opened: title, 2/4, two sharps and two repeated 8-bar strains match the ABC.',
  },
  'success-to-the-campaign': {
    url: 'https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/book/JohnTreat/GftF/102_Success_to_the_Campaign/0000',
    edition: 'John Treat, Gamut for the Fifes, 1779 (ABC by John Chambers, trillian.mit.edu, 2017)',
    page: 'p. 9 #2',
    transcribed: '2026-12-01',
    note: 'Key as printed (G). Chambers copied the missing first note of strain 2 (d) from bar 11.',
  },
  'morellis-lesson': {
    url: 'https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/abc/Vintage/march/Morellis_Lesson-G-36-4/0000',
    edition: 'Thomas Nixon Jr. / Joseph Long copybook, c. 1776-78 (ABC by A. Kuntz, Fiddler\'s Companion)',
    page: 'p. 91',
    transcribed: '2026-12-01',
    note: 'Key as printed (G). Cut time written as 4/4.',
  },
  'the-general-toast': {
    url: 'https://trillian.mit.edu/~jc/music/book/DftY/1779/Straight/04_General_Toast.abc',
    edition: 'Thomas Straight, Twenty Four Favourite Dances for the Year 1779, London 1779 (ABC by John Chambers, 2014)',
    page: 'p. 2 #2',
    transcribed: '2026-12-01',
    note: 'Key as printed (G). From Sheridan, The School for Scandal (1777).',
  },
  'god-save-the-king': {
    url: 'https://trillian.mit.edu/~jc/music/book/JohnTreat/GftF/141_God_Save_the_King.abc',
    edition: 'John Treat, Gamut for the Fifes, 1779 (ABC by John Chambers, 2017; scan https://trillian.mit.edu/~jc/music/book/JohnTreat/GftF/141_God_Save_the_King.abc)',
    page: 'p. 14 #1',
    transcribed: '2026-12-01',
    note: 'Key as printed (D). Both strains repeated, as this book marks them.',
  },
  'la-marseillaise': {
    url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1891',
    edition: 'Rouget de Lisle, Chant de guerre pour l\'Armee du Rhin, Paris: Bignon 1792 (Mutopia 1891, typeset by Coyau; scan BnF ark:/12148/cb397916744)',
    page: 'voice part, single page',
    transcribed: '2026-12-01',
    note: 'Key as printed (C). Cut time written as 4/4. Two leading rests of the 2-beat pickup dropped, so the pickup is 1.25 beats. Closing 6-bar instrumental rest dropped.',
  },
  'british-grenadiers': {
    url: 'https://abcnotation.com/tunePage?a=trillian.mit.edu/~jc/music/book/Kerr/MM3-V1/0749',
    edition: 'James Kerr, Merry Melodies vol. 3, Glasgow c. 1880 (ABC by John Chambers, 2016)',
    page: 'p. 42 #380',
    transcribed: '2026-12-01',
    note: 'Key as printed (D). Both strains repeated as marked.',
  },
  'au-clair-de-la-lune': {
    url: 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1111',
    edition: 'Felix Horetzky, 60 National Airs of Different Nations, London: Chappell, n.d. (Boije collection 268; Mutopia 1111, typeset by Stan Sanderson)',
    page: 'No. 21, top voice, bars 1-8',
    transcribed: '2026-12-01',
    note: 'Station 1. Transposed down a fourth from C to G. Values doubled: 2/4 in eighths written as 4/4 in quarters. The middle strain (F sharp, low D) is left out.',
  },
  'amazing-grace': {
    url: 'https://archive.org/details/coronationhymns0000eoex_f0r6/page/n281/mode/1up',
    edition: 'E. O. Excell, Coronation Hymns, Chicago: E. O. Excell 1910, arr. by E. O. Excell',
    page: 'No. 282 (scan page n281), soprano line',
    transcribed: '2026-12-01',
    note: 'Station 8. Key as printed (G). Two printed slurs marked with ~.',
  },
  'oh-susanna': {
    url: 'https://litsdigital.hamilton.edu/node/98612',
    edition: 'Gumbo Chaff (Elias Howe), The Complete Preceptor for the Banjo, Boston: Oliver Ditson 1851 (Hamilton College Library scan)',
    page: 'p. 4 (scan image s006), "O! Susanna"',
    transcribed: '2026-12-01',
    note: 'Station 13. Key as printed (D). No repeats printed. An eighth rest after the short bar 8 keeps the chorus on the downbeat.',
  },
  'swing-low-sweet-chariot': {
    url: 'https://archive.org/details/cu31924022492304/page/n151/mode/1up',
    edition: 'J. B. T. Marsh, The Story of the Jubilee Singers; With Their Songs, Boston: Houghton, Mifflin 1881',
    page: 'p. 126, No. 2, soprano line',
    transcribed: '2026-12-01',
    note: 'Station 13. Key as printed (F). Chorus only (to Fine). Fermata played in time.',
  },
  'joy-to-the-world': {
    url: 'https://archive.org/details/coronationhymns0000eoex_f0r6/page/n263/mode/1up',
    edition: 'E. O. Excell, Coronation Hymns, Chicago: E. O. Excell 1910 (Watts, Handel)',
    page: 'No. 252 (scan pages n263-n264), soprano line',
    transcribed: '2026-12-01',
    note: 'Station 13. Key as printed (D). The curves on "And heav\'n" are read as voice ties, not marked as slurs.',
  },
};

export const LIBRARY: Song[] = [
  jingleBells,
  nuTandas,
  varTupp,
  utiGronaLunden,
  ulvRavOchHare,
  vindenGarITraden,
  nuGronskarDet,
  skyeBoatSong,
  frenchBranle,
  koral300,
  farandole,
  traPaNalen,
  detStodEnJungfru,
  denBlomstertid,
  evighetspolskan,
  klingKlang,
  fairyDance,
  langdans,
  vysjnij,
  blinka,
  broderJakob,
  gubbenNoak,
  baBaVitaLamm,
  imseVimse,
  yorkFusiliers,
  roadToBoston,
  successToTheCampaign,
  morellisLesson,
  generalToast,
  godSaveTheKing,
  marseillaise,
  britishGrenadiers,
  britishGrenadiersSong,
  auClair,
  amazingGrace,
  ohSusanna,
  swingLow,
  joyToTheWorld,
];

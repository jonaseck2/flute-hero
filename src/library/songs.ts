import { parseMelody } from '../song/notation';
import type { Song, TimeSig } from '../song/types';

// Built-in library: public-domain melodies only.
// The first 19 songs are transcribed from photos of the children's own sheet music, so the
// melody matches the version they play. Written pitch for soprano recorder, key as on the sheet.
// Repeats are played once (A A B B form, first/second endings as printed).
// The last 10 songs are well-known Swedish public-domain songs written from memory.

type Spec = {
  id: string;
  title: string;
  bpm: number;
  timeSig: TimeSig;
  keySig: number;
  pickupBeats?: number;
  melody: string;
};

function song(s: Spec): Song {
  return {
    id: s.id,
    title: s.title,
    bpm: s.bpm,
    notes: parseMelody(s.melody),
    timeSig: s.timeSig,
    pickupBeats: s.pickupBeats ?? 0,
    keySig: s.keySig,
    source: 'library',
    libraryId: s.id,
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
  melody: `
    D4:1 | B4:1 B4:1 A4:1 A4:1 | G4:1 E4:1 D4:1 r:0.5 D4:0.5 | E4:1 E4:1 A4:1 F#4:1 | G4:2 r:1 D4:1 |
    C5:1 C5:1 B4:1 B4:1 | A4:1 F#4:1 D4:1 r:0.5 D4:0.5 | F#4:1 F#4:1 A4:1 A4:1 | G4:3`,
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

const smaGrodornaA = 'G4:1.5 G4:0.5 G4:1 B4:1 | A4:1.5 A4:0.5 A4:1 C5:1 | B4:1 B4:1 A4:1 A4:1 | G4:4';
const smaGrodorna = song({
  id: 'sma-grodorna',
  title: 'Små grodorna',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  melody: `${twice(smaGrodornaA)} |
    D5:1 B4:1 D5:1 B4:1 | D5:1 B4:1 G4:2 | D5:1 B4:1 D5:1 B4:1 | A4:1 B4:1 G4:2`,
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

const hejTomtegubbar = song({
  id: 'hej-tomtegubbar',
  title: 'Hej tomtegubbar',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    D4:1 | G4:1 G4:0.5 G4:0.5 G4:1 B4:1 | A4:1 A4:0.5 A4:0.5 A4:1 C5:1 | B4:1 D5:1 C5:1 A4:1 | G4:3 D4:1 |
    G4:1 G4:0.5 G4:0.5 G4:1 B4:1 | A4:1 A4:0.5 A4:0.5 A4:1 C5:1 | B4:1 D5:1 C5:1 A4:1 | G4:3`,
});

const staffan = song({
  id: 'staffan-var-en-stalledrang',
  title: 'Staffan var en stalledräng',
  bpm: 100,
  timeSig: [3, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    D4:1 | G4:1 G4:1 A4:1 | B4:2 G4:1 | A4:1 A4:1 F#4:1 | G4:2 B4:1 |
    D5:1 D5:1 C5:1 | B4:2 G4:1 | A4:1 B4:1 A4:1 | G4:3`,
});

const nuArDetJulIgen = song({
  id: 'nu-ar-det-jul-igen',
  title: 'Nu är det jul igen',
  bpm: 110,
  timeSig: [4, 4],
  keySig: 1,
  pickupBeats: 1,
  melody: `
    D4:1 | G4:1 G4:1 G4:1 B4:1 | A4:1 A4:1 A4:1 C5:1 | B4:1 B4:1 B4:1 D5:1 | C5:1 B4:1 A4:1 D4:1 |
    G4:1 G4:1 G4:1 B4:1 | A4:1 A4:1 A4:1 C5:1 | B4:1 D5:1 A4:1 F#4:1 | G4:3`,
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

const prastensKraka = song({
  id: 'prastens-lilla-kraka',
  title: 'Prästens lilla kråka',
  bpm: 110,
  timeSig: [2, 4],
  keySig: 1,
  melody: `
    G4:0.5 G4:0.5 B4:0.5 B4:0.5 | D5:0.5 D5:0.5 B4:1 | C5:0.5 C5:0.5 A4:0.5 A4:0.5 | B4:0.5 B4:0.5 G4:1 |
    G4:0.5 G4:0.5 B4:0.5 B4:0.5 | D5:0.5 D5:0.5 B4:1 | A4:0.5 B4:0.5 A4:0.5 F#4:0.5 | G4:2`,
});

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
  smaGrodorna,
  gubbenNoak,
  baBaVitaLamm,
  hejTomtegubbar,
  staffan,
  nuArDetJulIgen,
  imseVimse,
  prastensKraka,
];

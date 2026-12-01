import { describe, expect, it } from 'vitest';
import { addOccurrences, gaps, isMastered, known, occurrences, requirements, skillRunInput, type RunMeta } from '../../src/progress/evidence';
import { SKILLS } from '../../src/progress/skills';
import { createStore, type Ev, type Progression } from '../../src/storage/store';
import type { NoteStat } from '../../src/game/weakness';
import { parseMelody } from '../../src/song/notation';
import type { Song } from '../../src/song/types';
import { transposeSong } from '../../src/song/transpose';

const song = (src: string, o: Partial<Song> = {}): Song => ({
  id: 't', title: 't', bpm: 80, notes: parseMelody(src), timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0, ...o,
});
const stat = (s: Song, i: number, o: Partial<NoteStat> = {}): NoteStat => ({
  midi: s.notes[i]!.midi, prevMidi: i > 0 ? s.notes[i - 1]!.midi : null, grade: 'perfect', cents: 0, wobble: 0, clean: true,
  dtMs: 0, beats: s.notes[i]!.beats, firstTry: true, squeak: false, ...o,
});
const clean = (s: Song): NoteStat[] => s.notes.map((_, i) => stat(s, i));
const meta = (o: Partial<RunMeta> = {}): RunMeta => ({ mode: 'playalong', level: 'medium', tempo: 0.85, stars: 3, listened: true, date: '2026-12-01', ...o });
const ids = (s: Song, stats: NoteStat[], m: RunMeta = meta()): string[] => occurrences(s, stats, m).map((o) => o.id);
const hit = (s: Song, stats: NoteStat[], id: string, m: RunMeta = meta()): boolean[] =>
  occurrences(s, stats, m).filter((o) => o.id === id).map((o) => o.hit);

describe('occurrences: note nodes', () => {
  it('maps every pitch to its node', () => {
    const table: [string, string][] = [
      ['G4:1', 'N1'], ['A4:1', 'N1'], ['B4:1', 'N1'], ['C5:1', 'N2'], ['D5:1', 'N3'], ['E4:1', 'N4'], ['D4:1', 'N5'], ['C4:1', 'N6'],
      ['F#4:1', 'N7'], ['F4:1', 'N8'], ['Bb4:1', 'N9'], ['C#5:1', 'N10'], ['E5:1', 'N11'], ['F5:1', 'N12'], ['G5:1', 'N12'], ['A5:1', 'N13'], ['B5:1', 'N13'],
    ];
    for (const [src, id] of table) {
      const s = song(src);
      expect(ids(s, clean(s)).filter((x) => x.startsWith('N')), src).toEqual([id]);
    }
  });
  it('a squeak or a retry is a miss; N11 also needs the pitch within 25 cents', () => {
    const s = song('C5:1 E5:1');
    expect(hit(s, [stat(s, 0, { squeak: true }), stat(s, 1)], 'N2')).toEqual([false]);
    expect(hit(s, [stat(s, 0, { firstTry: false }), stat(s, 1)], 'N2')).toEqual([false]);
    expect(hit(s, [stat(s, 0), stat(s, 1, { cents: 24 })], 'N11')).toEqual([true]);
    expect(hit(s, [stat(s, 0), stat(s, 1, { cents: 26 })], 'N11')).toEqual([false]);
    expect(hit(s, [stat(s, 0), stat(s, 1, { cents: -26 })], 'N11')).toEqual([false]);
  });
});

describe('occurrences: technique nodes', () => {
  it('T1 is a repeated pitch', () => {
    const s = song('G4:1 G4:1 A4:1');
    expect(hit(s, clean(s), 'T1')).toEqual([true]);
    expect(hit(s, [stat(s, 0), stat(s, 1, { firstTry: false, grade: null }), stat(s, 2)], 'T1')).toEqual([false]);
  });
  it('T2 is every note and needs wobble <= 12 and |cents| <= 25', () => {
    const s = song('G4:1 A4:1 B4:1');
    expect(hit(s, clean(s), 'T2')).toEqual([true, true, true]);
    expect(hit(s, [stat(s, 0, { wobble: 13 }), stat(s, 1, { cents: 26 }), stat(s, 2, { wobble: 12, cents: 25 })], 'T2')).toEqual([false, false, true]);
  });
  it('T3 is the notes at or below E4', () => {
    const s = song('G4:1 E4:1 D4:1 C4:1 F4:1');
    expect(hit(s, clean(s), 'T3')).toEqual([true, true, true]);
  });
  it('T5 is a change of thumb state', () => {
    const s = song('G4:1 A4:1 D5:1 C5:1 E5:1');
    expect(hit(s, clean(s), 'T5')).toEqual([true, true, true]); // A4 to D5, D5 to C5, C5 to E5
  });
  it('T4 is the notes marked slur, a hit when the detected onset is slurred and first try', () => {
    const s = song('G4:1 ~A4:1 B4:1 ~C5:1');
    expect(hit(s, clean(s), 'T4')).toEqual([false, false]);
    expect(hit(s, s.notes.map((_, i) => stat(s, i, { slur: true })), 'T4')).toEqual([true, true]);
    expect(hit(s, s.notes.map((_, i) => stat(s, i, { slur: i === 1, firstTry: i !== 3 })), 'T4')).toEqual([true, false]);
  });
  it('T4 is no occurrence in a song without slur marks', () => {
    const s = song('G4:1 A4:1');
    expect(ids(s, clean(s))).not.toContain('T4');
  });
});

describe('occurrences: rhythm and meter nodes', () => {
  it('R1 is lengths 1 to 4 (whole numbers)', () => {
    const s = song('G4:1 G4:2 G4:3 G4:4 G4:0.5 G4:1.5');
    expect(hit(s, clean(s), 'R1')).toHaveLength(4);
  });
  it('R2 and R5 are eighths and sixteenths', () => {
    const s = song('G4:0.5 A4:0.5 G4:0.25 A4:0.25');
    expect(hit(s, clean(s), 'R2')).toHaveLength(2);
    expect(hit(s, clean(s), 'R5')).toHaveLength(2);
  });
  it('R3 is note 0 of a song with a pickup only', () => {
    const a = song('G4:1 A4:1', { pickupBeats: 1 });
    expect(hit(a, clean(a), 'R3')).toEqual([true]);
    const b = song('G4:1 A4:1');
    expect(hit(b, clean(b), 'R3')).toEqual([]);
  });
  it('R4 is the eighth after a dotted quarter, R6 the sixteenth after a dotted eighth', () => {
    const s = song('G4:1.5 A4:0.5 G4:0.75 A4:0.25 B4:0.5');
    expect(hit(s, clean(s), 'R4')).toHaveLength(1);
    expect(hit(s, clean(s), 'R6')).toHaveLength(1);
  });
  it('R7 is a note of one beat or more that starts on x.5, counted from the bar line', () => {
    const s = song('G4:0.5 A4:1 G4:0.5 B4:1.5 G4:0.5');
    expect(hit(s, clean(s), 'R7')).toHaveLength(1); // A4 at 0.5; B4 at 2.0 is on the beat
    const withPickup = song('G4:0.5 A4:1 G4:0.5', { pickupBeats: 0.5 });
    expect(hit(withPickup, clean(withPickup), 'R7')).toHaveLength(0); // A4 at 0.5 is on the bar line
    const jig = song('G4:1.5 A4:1.5', { timeSig: [6, 8] });
    expect(hit(jig, clean(jig), 'R7')).toHaveLength(0);
  });
  it('rhythm hits need a graded note within 120 ms; Practice records none', () => {
    const s = song('G4:1 A4:1 B4:1 G4:1');
    const stats = [stat(s, 0, { dtMs: 120 }), stat(s, 1, { dtMs: -121 }), stat(s, 2, { dtMs: null, grade: null, firstTry: false }), stat(s, 3, { dtMs: 40 })];
    expect(hit(s, stats, 'R1')).toEqual([true, false, true]); // the missed note (dtMs null) is no rhythm evidence
    expect(hit(s, stats, 'R1', meta({ mode: 'practice' }))).toEqual([]);
  });
  it('M1 and M2 are the graded notes in 3/4 and 6/8', () => {
    const w = song('G4:1 A4:1 B4:1', { timeSig: [3, 4] });
    expect(hit(w, clean(w), 'M1')).toEqual([true, true, true]);
    expect(hit(w, clean(w), 'M2')).toEqual([]);
    const j = song('G4:1 A4:0.5', { timeSig: [6, 8] });
    expect(hit(j, clean(j), 'M2')).toEqual([true, true]);
  });
});

describe('occurrences: key, run and ear nodes', () => {
  it('K1 is the notes the key signature alters', () => {
    const g = song('F#4:1 F4:1 G4:1', { keySig: 1 });
    expect(hit(g, clean(g), 'K1')).toHaveLength(1);
    const f = song('Bb4:1 B4:1 A4:1', { keySig: -1 });
    expect(hit(f, clean(f), 'K1')).toHaveLength(1);
    const c = song('F#4:1 Bb4:1');
    expect(hit(c, clean(c), 'K1')).toHaveLength(0);
  });
  it('P1 is one occurrence per Play-along run at full tempo; a 2-star run is a miss', () => {
    const s = song('G4:1 A4:1');
    expect(hit(s, clean(s), 'P1', meta({ tempo: 1 }))).toEqual([true]);
    expect(hit(s, clean(s), 'P1', meta({ tempo: 1, stars: 2 }))).toEqual([false]);
    expect(hit(s, clean(s), 'P1', meta({ tempo: 0.85 }))).toEqual([]);
    expect(hit(s, clean(s), 'P1', meta({ tempo: 1, mode: 'practice' }))).toEqual([]);
  });
  it('E2 counts the notes of runs without Listen only', () => {
    const s = song('G4:1 A4:1');
    expect(hit(s, clean(s), 'E2', meta({ listened: true }))).toEqual([]);
    expect(hit(s, clean(s), 'E2', meta({ listened: false }))).toEqual([true, true]);
    expect(hit(s, [stat(s, 0, { firstTry: false }), stat(s, 1)], 'E2', meta({ listened: false }))).toEqual([false, true]);
  });
  it('E1 is one occurrence per Ear item and is a hit when every note is first-try', () => {
    const s = song('G4:1 A4:1 B4:1');
    expect(hit(s, clean(s), 'E1', meta({ mode: 'practice', ear: true }))).toEqual([true]);
    expect(hit(s, [stat(s, 0), stat(s, 1, { firstTry: false }), stat(s, 2)], 'E1', meta({ mode: 'practice', ear: true }))).toEqual([false]);
    expect(hit(s, clean(s), 'E1')).toEqual([]);
  });
  it('a timed-out Ear item records only the notes reached, and silence records nothing', () => {
    const s = song('G4:1 A4:1 B4:1 C5:1 D5:1 E5:1');
    const stats = s.notes.map((_, i) => (i < 2 ? stat(s, i) : stat(s, i, { grade: null, firstTry: false })));
    const m = meta({ mode: 'practice', ear: true, unreachedFrom: 2 });
    // Notes 0-1 are G4 and A4, each N1 and T2. Notes 2-5 (B4, C5, D5, E5) would add N1, N2, N3, N11 if recorded.
    expect(ids(s, stats, m)).toEqual(['N1', 'T2', 'N1', 'T2', 'E1']);
    expect(hit(s, stats, 'E1', m)).toEqual([false]);
    const silent = s.notes.map((_, i) => stat(s, i, { grade: null, firstTry: false }));
    expect(occurrences(s, silent, meta({ mode: 'practice', ear: true, unreachedFrom: 0 }))).toEqual([]);
  });
  it('a run whose stats do not match the song gives nothing (a bar loop)', () => {
    const s = song('G4:1 A4:1 B4:1');
    expect(occurrences(s, clean(s).slice(0, 2), meta())).toEqual([]);
  });
  it('requirements lists the note, rhythm and meter nodes only', () => {
    const s = song('G4:1.5 A4:0.5 C5:1', { timeSig: [3, 4], pickupBeats: 1 });
    expect(requirements(s).sort()).toEqual(['M1', 'N1', 'N2', 'R1', 'R2', 'R3', 'R4'].sort());
  });
});

const mk = (n: number, days: string[], recent: string): Ev => ({ recent, n, days });
describe('mastery', () => {
  const D1 = '2026-12-01';
  const D2 = '2026-12-02';
  const run = (hits: number, total: number): boolean[] => Array.from({ length: total }, (_, i) => i < hits);
  it('needs 8 occurrences: 7 are not enough', () => {
    const ev7 = addOccurrences(addOccurrences(undefined, run(7, 7), D1), [], D2);
    expect(isMastered(ev7)).toBe(false);
    const ev8 = addOccurrences(addOccurrences(undefined, run(4, 4), D1), run(4, 4), D2);
    expect(isMastered(ev8)).toBe(true);
    expect(ev8.masteredAt).toBe(D2);
  });
  it('needs 2 distinct dates', () => {
    expect(isMastered(addOccurrences(undefined, run(10, 10), D1))).toBe(false);
    expect(isMastered(addOccurrences(addOccurrences(undefined, run(5, 5), D1), run(5, 5), D1))).toBe(false);
    expect(isMastered(addOccurrences(addOccurrences(undefined, run(5, 5), D1), run(5, 5), D2))).toBe(true);
  });
  it('needs 85 % of the last 20: 17 of 20 passes, 16 of 20 and 11 of 13 do not', () => {
    const base = mk(0, [D1], '');
    expect(isMastered(addOccurrences(base, run(17, 20), D2))).toBe(true);
    expect(isMastered(addOccurrences(base, run(16, 20), D2))).toBe(false);
    expect(isMastered(addOccurrences(base, run(11, 13), D2))).toBe(false); // 84.6 %
  });
  it('keeps 20 occurrences and 5 dates', () => {
    let ev: Ev | undefined;
    for (let d = 1; d <= 7; d++) ev = addOccurrences(ev, run(5, 5), `2026-12-0${d}`);
    expect(ev!.recent).toHaveLength(20);
    expect(ev!.n).toBe(35);
    expect(ev!.days).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
  });
  it('masteredAt stays after 20 misses', () => {
    const m = addOccurrences(addOccurrences(undefined, run(5, 5), D1), run(5, 5), D2);
    expect(isMastered(m)).toBe(true);
    const later = addOccurrences(m, run(0, 20), '2026-12-03');
    expect(later.recent).toBe('0'.repeat(20));
    expect(later.masteredAt).toBe(D2);
    expect(isMastered(later)).toBe(true);
  });
  it('P1 needs 3 stars on 2 different songs on 2 different dates', () => {
    const p1 = (ev: Ev | undefined, hit: boolean, date: string, songId: string): Ev => addOccurrences(ev, [hit], date, 'P1', songId);
    // Two 3-star runs of one song on day 1 and any run on day 2: one song, one hit date.
    expect(isMastered(p1(p1(p1(undefined, true, D1, 'a'), true, D1, 'a'), false, D2, 'b'))).toBe(false);
    expect(isMastered(p1(p1(p1(undefined, true, D1, 'a'), true, D1, 'a'), true, D2, 'a'))).toBe(false); // 2 dates, 1 song
    expect(isMastered(p1(p1(undefined, true, D1, 'a'), true, D1, 'b'))).toBe(false); // 2 songs, 1 date
    expect(isMastered(p1(p1(undefined, true, D1, 'a'), false, D2, 'b'))).toBe(false);
    expect(isMastered(p1(p1(undefined, true, D1, 'a'), true, D2, 'b'))).toBe(true);
  });
});

const prog = (o: Partial<Progression> = {}): Progression => ({ evidence: {}, credited: {}, stamps: {}, ignored: [], welcomed: false, backfilled: false, placed: false, earRung: 0, ...o });
describe('known and gaps', () => {
  it('the map has 35 nodes whose prerequisites exist', () => {
    expect(SKILLS).toHaveLength(35);
    const have = new Set(SKILLS.map((s) => s.id));
    for (const s of SKILLS) for (const n of s.needs) expect(have.has(n), `${s.id} needs ${n}`).toBe(true);
  });
  it('known is mastered or credited', () => {
    expect(known(prog(), 'N1')).toBe(false);
    expect(known(prog({ credited: { N1: 'song' } }), 'N1')).toBe(true);
    expect(known(prog({ evidence: { N1: { recent: '1', n: 1, days: [], masteredAt: '2026-12-01' } } }), 'N1')).toBe(true);
  });
  it('a gap has every prerequisite known, is not known and is not ignored', () => {
    expect(gaps(prog())).toEqual(['N1', 'R1', 'P1', 'H1']); // H1 is open always, as the ladder's step 1
    const g = gaps(prog({ credited: { N1: 'song', R1: 'song' } }));
    expect(g).toContain('N2');
    expect(g).toContain('N4');
    expect(g).toContain('R2');
    expect(g).not.toContain('N1');
    expect(g).not.toContain('N3'); // needs N2
    expect(g).not.toContain('N5'); // needs N4
  });
  it('an ignored node is not a gap', () => {
    const g = gaps(prog({ credited: { N1: 'song', R1: 'song' }, ignored: ['N2', 'R2'] }));
    expect(g).not.toContain('N2');
    expect(g).not.toContain('R2');
    expect(g).toContain('N4');
  });
});

describe('store.recordSkillRun', () => {
  const s = song('G4:1 A4:1 B4:1 G4:1');
  const m = meta({ listened: false });
  it('adds occurrences to the evidence', () => {
    const store = createStore(null);
    store.recordSkillRun(s, clean(s), m);
    const p = store.getProgression();
    expect(p.evidence.N1).toEqual({ recent: '1111', n: 4, days: ['2026-12-01'] });
    expect(p.evidence.R1?.n).toBe(4);
  });
  it('writes nothing when progression is off', () => {
    const store = createStore(null);
    store.setSettings({ features: { progression: false } });
    store.recordSkillRun(s, clean(s), m);
    expect(store.getProgression().evidence).toEqual({});
  });
  it('writes nothing for alto and tenor, and resumes for soprano', () => {
    const store = createStore(null);
    store.setSettings({ features: { instruments: true }, instrument: 'alto' });
    store.recordSkillRun(s, clean(s), m);
    expect(store.getProgression().evidence).toEqual({});
    store.setSettings({ instrument: 'soprano' });
    store.recordSkillRun(s, clean(s), m);
    expect(store.getProgression().evidence.N1?.n).toBe(4);
  });
  it('a stored instrument is ignored while the instruments feature is off', () => {
    const store = createStore(null);
    store.setSettings({ features: { instruments: false }, instrument: 'alto' });
    store.recordSkillRun(s, clean(s), m);
    expect(store.getProgression().evidence.N1?.n).toBe(4);
  });
  it('a worse later run never clears a mastery', () => {
    const store = createStore(null);
    store.recordSkillRun(s, clean(s), m);
    store.recordSkillRun(s, clean(s), { ...m, date: '2026-12-02' });
    store.recordSkillRun(s, clean(s), { ...m, date: '2026-12-02' });
    expect(store.getProgression().evidence.N1?.masteredAt).toBe('2026-12-02');
    const bad = s.notes.map((_, i) => stat(s, i, { firstTry: false, grade: null }));
    for (let k = 0; k < 6; k++) store.recordSkillRun(s, bad, { ...m, date: '2026-12-03' });
    expect(store.getProgression().evidence.N1?.masteredAt).toBe('2026-12-02');
  });
});

describe('skillRunInput: evidence reads the song as played', () => {
  it('a +2 transpose turns F4 (N8) into G4 (N1) and the stats follow the shift', () => {
    const stored = song('F4:1 A4:1');
    const played = transposeSong(stored, 2);
    const stats = clean(stored);
    expect(ids(stored, stats).filter((x) => x.startsWith('N'))).toEqual(['N8', 'N1']);
    const run = skillRunInput(played, stats, 2, meta());
    expect(occurrences(run.song, run.stats, run.meta).map((o) => o.id).filter((x) => x.startsWith('N'))).toEqual(['N1', 'N1']);
    expect(run.stats.map((s) => s.midi)).toEqual([67, 71]);
    expect(run.stats[1]!.prevMidi).toBe(67);
    expect(run.meta.songId).toBe('t');
  });
  it('shift 0 passes the stats through', () => {
    const s = song('G4:1');
    const stats = clean(s);
    expect(skillRunInput(s, stats, 0, meta()).stats).toBe(stats);
  });
});

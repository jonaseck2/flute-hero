import { afterAll, describe, expect, it } from 'vitest';
import fixtureJson from '../fixtures/store-station10.json';
import { LIBRARY } from '../../src/library/songs';
import { known } from '../../src/progress/evidence';
import {
  STATIONS, backfill, creditRun, currentStation, exerciseById, newStamps, requires, reviewSong, stampDone, stationDone, stationExercises, stationOf,
} from '../../src/progress/stations';
import { isValidSong } from '../../src/song/validate';
import { createStore, type Progression } from '../../src/storage/store';
import { playOffline } from '../helpers/playOffline';
import { renderPerformance } from '../helpers/virtualPlayer';

// Research placement (docs/research/2026-12-01-progression-research.md, section 3), the original 24 library songs.
const RESEARCH: Record<number, string[]> = {
  2: ['jingle-bells'],
  4: ['ulv-rav-och-hare', 'french-branle'],
  5: ['blinka-lilla-stjarna', 'broder-jakob', 'gubben-noak', 'ba-ba-vita-lamm'],
  6: ['uti-grona-lunden', 'langdans-fran-skane'],
  // nu-tandas moved 7 -> 8 on 2026-12-01: the corrected melody (1899 first print) has dotted quarters.
  7: ['nu-gronskar-det', '300-arig-koral', 'den-blomstertid-nu-kommer', 'fairy-dance', 'vysjnij-volotjok'],
  8: ['nu-tandas-tusen-juleljus', 'vinden-gar-i-traden', 'skye-boat-song', 'det-stod-en-jungfru'],
  9: ['farandole', 'tra-pa-nalen', 'imse-vimse-spindel'],
  10: ['var-tupp-ar-dod', 'evighetspolskan'],
  11: ['kling-klang'],
};
// Added after the research: public-domain marches and anthems. Placed by stationOf, printed, checked only for a valid station.
const NEWER = ['york-fusiliers', 'road-to-boston', 'success-to-the-campaign', 'morellis-lesson', 'the-general-toast', 'god-save-the-king', 'la-marseillaise', 'british-grenadiers', 'british-grenadiers-song'];
// Public-domain tunes added for the Path (progression plan, Task 5), at the station stationOf gives them.
const PATH: Record<number, string[]> = {
  1: ['au-clair-de-la-lune'],
  8: ['amazing-grace'],
  13: ['oh-susanna', 'swing-low-sweet-chariot', 'joy-to-the-world'],
};
const RATE = 48000;
const DATE = '2026-12-01';

function fake(blob?: string): Storage {
  const m = new Map<string, string>();
  if (blob) m.set('flute-hero.v1', blob);
  return {
    get length() { return m.size; }, clear: () => m.clear(), getItem: (k) => m.get(k) ?? null, key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); }, setItem: (k, v) => { m.set(k, v); },
  };
}
const fixture = (): string => JSON.stringify(fixtureJson);
const meta = (o: Partial<Parameters<typeof creditRun>[2]> = {}): Parameters<typeof creditRun>[2] =>
  ({ mode: 'practice', level: 'medium', tempo: 0.85, stars: 3, listened: false, date: DATE, ...o });
const empty = (): Progression => createStore(null).getProgression();

const table: string[] = [];
afterAll(() => console.log(`\nStation of every library song\n${table.join('\n')}`));

describe('stationOf', () => {
  it('puts the 24 research songs at the research station', () => {
    for (const [n, ids] of Object.entries(RESEARCH)) {
      for (const id of ids) expect(stationOf(LIBRARY.find((s) => s.id === id)!), id).toBe(Number(n));
    }
    expect(Object.values(RESEARCH).flat()).toHaveLength(24);
  });
  it('places the newer songs at a valid station and prints the table', () => {
    for (const id of NEWER) {
      const s = LIBRARY.find((x) => x.id === id);
      expect(s, id).toBeDefined();
      expect(stationOf(s!)).toBeGreaterThanOrEqual(1);
      expect(stationOf(s!)).toBeLessThanOrEqual(STATIONS.length);
    }
    for (const s of LIBRARY) table.push(`${String(stationOf(s)).padStart(2)}  ${s.id}  (${requires(s).join(' ')})`);
  });
  it('puts the Path songs at their station, so stations 1 and 13 hold a library song', () => {
    for (const [n, ids] of Object.entries(PATH)) {
      for (const id of ids) expect(stationOf(LIBRARY.find((s) => s.id === id)!), id).toBe(Number(n));
    }
    for (const n of [1, 13]) expect(LIBRARY.some((s) => stationOf(s) === n), `station ${n}`).toBe(true);
  });
  it('a song that needs nothing sits at station 1', () => {
    expect(stationOf({ ...LIBRARY[0]!, pickupBeats: 0, timeSig: [4, 4], notes: [{ midi: 68, beat: 0, beats: 2 }, { midi: 61, beat: 2, beats: 2 }] })).toBe(1);
  });
});

describe('stationExercises', () => {
  it('every station has 2 exercises with ids ex-<n>-1 and ex-<n>-2, and exerciseById finds them', () => {
    for (const s of STATIONS) {
      const ex = stationExercises(s.n);
      expect(ex.map((e) => e.id)).toEqual([`ex-${s.n}-1`, `ex-${s.n}-2`]);
      for (const e of ex) expect(exerciseById(e.id)).toEqual(e);
    }
    expect(stationExercises(0)).toEqual([]);
    expect(stationExercises(14)).toEqual([]);
    expect(exerciseById('ex-1-3')).toBeNull();
    expect(exerciseById('jingle-bells')).toBeNull();
  });
  it('are deterministic', () => {
    expect(stationExercises(5)).toEqual(stationExercises(5));
  });
  it('last 20 to 40 s, stay in MIDI 60-86, sit on the 1/12 lattice and are valid songs', () => {
    for (const s of STATIONS) {
      for (const e of stationExercises(s.n)) {
        const end = Math.max(...e.notes.map((n) => n.beat + n.beats));
        const secs = (end * 60) / e.bpm;
        expect(secs, `${e.id} seconds`).toBeGreaterThanOrEqual(20);
        expect(secs, `${e.id} seconds`).toBeLessThanOrEqual(40);
        for (const n of e.notes) {
          expect(n.midi, e.id).toBeGreaterThanOrEqual(60);
          expect(n.midi, e.id).toBeLessThanOrEqual(86);
          expect(Math.abs(n.beat * 12 - Math.round(n.beat * 12)), `${e.id} beat ${n.beat}`).toBeLessThan(1e-6);
          expect(Math.abs(n.beats * 12 - Math.round(n.beats * 12)), `${e.id} beats ${n.beats}`).toBeLessThan(1e-6);
        }
        expect(isValidSong(e), e.id).toBe(true);
      }
    }
  });
  it('sit at or before their station and together cover its note, rhythm and meter nodes', () => {
    for (const s of STATIONS) {
      const ex = stationExercises(s.n);
      for (const e of ex) expect(stationOf(e), e.id).toBeLessThanOrEqual(s.n);
      const need = new Set(ex.flatMap(requires));
      for (const id of s.done) if (id[0] !== 'T') expect(need.has(id), `station ${s.n} ${id}`).toBe(true);
    }
  });
  it('station 12 holds a slur exercise: notes marked slur, with a pitch change into each', () => {
    const slurred = stationExercises(12).flatMap((e) => e.notes.filter((n) => n.slur));
    expect(slurred.length).toBeGreaterThanOrEqual(8);
    const e = stationExercises(12)[1]!;
    e.notes.forEach((n, i) => { if (n.slur) expect(n.midi).not.toBe(e.notes[i - 1]!.midi); });
  });
  it('every station has at least 1 song or 2 exercises', () => {
    for (const s of STATIONS) expect(LIBRARY.filter((x) => stationOf(x) === s.n).length + stationExercises(s.n).length).toBeGreaterThanOrEqual(1);
    expect(STATIONS.filter((s) => LIBRARY.every((x) => stationOf(x) !== s.n)).every((s) => stationExercises(s.n).length === 2)).toBe(true);
  });
});

describe('closed loop: the exercises of stations 1 and 3', () => {
  for (const n of [1, 3]) {
    it(`station ${n}: both exercises, rendered and played at Medium in Practice, give 3 stars and credit the station`, () => {
      const store = createStore(null);
      for (const e of stationExercises(n)) {
        const run = playOffline(e, renderPerformance(e, { sampleRate: RATE }), RATE, 'practice', 'medium');
        expect(run.stars, `${e.id} stars`).toBe(3);
        store.recordSkillRun(e, run.stats, meta({ stars: run.stars }));
      }
      const p = store.getProgression();
      for (const id of STATIONS[n - 1]!.done) expect(known(p, id), `station ${n} ${id}`).toBe(true);
      expect(stationDone(p, n)).toBe(true);
      expect(p.stamps[n]).toBe(DATE);
      expect(currentStation(p)).toBe(2);
    }, 60_000);
  }
  it('station 12: the slur exercise, played with its marked slurs, credits T4', () => {
    const e = stationExercises(12)[1]!;
    const slurAt = e.notes.flatMap((n, i) => (n.slur ? [i] : []));
    const run = playOffline(e, renderPerformance(e, { sampleRate: RATE, tongueAll: true, slurAt }), RATE, 'practice', 'medium');
    expect(run.stars).toBe(3);
    const store = createStore(null);
    store.recordSkillRun(e, run.stats, meta({ stars: run.stars }));
    store.recordSkillRun(e, run.stats, meta({ stars: run.stars, date: '2026-12-02' }));
    const p = store.getProgression();
    expect(known(p, 'T4')).toBe(true);
    expect(known(p, 'N13')).toBe(true);
    expect(p.evidence.T4!.recent).toMatch(/1/);
  }, 60_000);
  it('station 12: the slur exercise tongued on every note credits and masters no T4; slurred on 2 dates it masters it', () => {
    const e = stationExercises(12)[1]!;
    const slurAt = e.notes.flatMap((n, i) => (n.slur ? [i] : []));
    const tongued = playOffline(e, renderPerformance(e, { sampleRate: RATE, tongueAll: true }), RATE, 'practice', 'medium');
    const slurred = playOffline(e, renderPerformance(e, { sampleRate: RATE, tongueAll: true, slurAt }), RATE, 'practice', 'medium');
    const store = createStore(null);
    store.recordSkillRun(e, tongued.stats, meta({ stars: tongued.stars }));
    store.recordSkillRun(e, tongued.stats, meta({ stars: tongued.stars, date: '2026-12-02' }));
    const t = store.getProgression();
    expect(t.credited.T4).toBeUndefined();
    expect(t.evidence.T4?.masteredAt).toBeUndefined();
    expect(known(t, 'T4')).toBe(false);
    expect(t.stamps[12]).toBeUndefined();
    store.recordSkillRun(e, slurred.stats, meta({ stars: slurred.stars }));
    store.recordSkillRun(e, slurred.stats, meta({ stars: slurred.stars, date: '2026-12-02' }));
    expect(store.getProgression().evidence.T4!.masteredAt).toBeDefined();
    expect(known(store.getProgression(), 'T4')).toBe(true);
  }, 120_000);
});

describe('creditRun and stations', () => {
  const jingle = LIBRARY.find((s) => s.id === 'jingle-bells')!;
  it('credits what the song requires at Medium or Hard with 2 or more stars, in either mode', () => {
    for (const m of [meta({ level: 'medium', stars: 2 }), meta({ level: 'hard', stars: 3, mode: 'playalong' })]) {
      const p = empty();
      const added = creditRun(p, jingle, m);
      expect(added.sort()).toEqual([...requires(jingle), 'T1'].sort());
      for (const id of requires(jingle)) expect(p.credited[id]).toBe('song');
    }
  });
  it('credits nothing at Easy, with 1 star, or for an Ear item', () => {
    for (const m of [meta({ level: 'easy' }), meta({ stars: 1 }), meta({ ear: true })]) {
      const p = empty();
      expect(creditRun(p, jingle, m)).toEqual([]);
      expect(p.credited).toEqual({});
    }
  });
  it('stationDone, currentStation, stampDone and newStamps', () => {
    const before = empty();
    expect(currentStation(before)).toBe(1);
    const p = empty();
    for (const e of stationExercises(1)) creditRun(p, e, meta());
    expect(stationDone(p, 1)).toBe(true);
    expect(stationDone(p, 2)).toBe(false);
    expect(stampDone(p, DATE)).toEqual([1]);
    expect(stampDone(p, '2026-12-05')).toEqual([]);
    expect(p.stamps[1]).toBe(DATE);
    expect(newStamps(before, p)).toEqual([1]);
    expect(currentStation(p)).toBe(2);
    for (const s of STATIONS) for (const e of stationExercises(s.n)) creditRun(p, e, meta());
    p.credited.T4 = 'placement'; // T4 comes from slur evidence, not song credit
    stampDone(p, DATE);
    expect(currentStation(p)).toBe(STATIONS.length + 1);
  });
});

describe('backfill', () => {
  it('stamps stations 1 to 10 from the stored runs and not 11 (fixture store-station10.json)', () => {
    const store = createStore(fake(fixture()));
    expect(store.getProgression().backfilled).toBe(false);
    backfill(store);
    const p = store.getProgression();
    expect(p.backfilled).toBe(true);
    expect(Object.keys(p.stamps).map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(stationDone(p, 11)).toBe(false);
    expect(currentStation(p)).toBe(11);
    expect(p.credited.N1).toBe('backfill');
    expect(p.credited.N12).toBeUndefined();
    // The stored stats replay into evidence, as Play-along (dtMs present) and without E2 and P1.
    expect(p.evidence.N1!.n).toBeGreaterThan(0);
    expect(p.evidence.R1!.n).toBeGreaterThan(0);
    expect(p.evidence.E2).toBeUndefined();
    expect(p.evidence.P1).toBeUndefined();
  });
  it('runs once: a second call changes nothing', () => {
    const store = createStore(fake(fixture()));
    backfill(store);
    const once = JSON.stringify(store.getProgression());
    backfill(store);
    expect(JSON.stringify(store.getProgression())).toBe(once);
  });
  it('does nothing while progression is off, and runs later', () => {
    const store = createStore(fake(fixture()));
    store.setSettings({ features: { progression: false } });
    backfill(store);
    expect(store.getProgression().backfilled).toBe(false);
    expect(store.getProgression().stamps).toEqual({});
    store.setSettings({ features: { progression: true } });
    backfill(store);
    expect(store.getProgression().backfilled).toBe(true);
  });
  it('a store with no runs is marked done and stamps nothing', () => {
    const store = createStore(null);
    backfill(store);
    expect(store.getProgression().backfilled).toBe(true);
    expect(store.getProgression().stamps).toEqual({});
  });
  it('a later 1-star run clears no credit, mastery or stamp', () => {
    const store = createStore(null);
    const s = LIBRARY.find((x) => x.id === 'jingle-bells')!;
    const stat = (n: { midi: number; beats: number }, i: number, good: boolean) => ({
      midi: n.midi, prevMidi: i ? s.notes[i - 1]!.midi : null, grade: good ? 'good' : null, cents: good ? 0 : 80, wobble: good ? 0 : 40, clean: good, dtMs: null,
      beats: n.beats, firstTry: good, squeak: !good,
    });
    const clean = s.notes.map((n, i) => stat(n, i, true)) as never;
    const bad = s.notes.map((n, i) => stat(n, i, false)) as never;
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-02', '2026-12-02']) store.recordSkillRun(s, clean, meta({ stars: 3, mode: 'playalong', date: d }));
    const before = store.getProgression();
    const mastered = Object.entries(before.evidence).filter(([, ev]) => ev!.masteredAt);
    expect(mastered.length).toBeGreaterThan(0);
    expect(Object.keys(before.credited).length).toBeGreaterThan(0);
    expect(Object.keys(before.stamps).length).toBeGreaterThan(0);
    for (let k = 0; k < 5; k++) store.recordSkillRun(s, bad, meta({ stars: 1, mode: 'playalong', date: '2026-12-0' + (k + 3) }));
    const after = store.getProgression();
    expect(after.credited).toEqual(before.credited);
    expect(after.stamps).toEqual(before.stamps);
    for (const [id, ev] of mastered) expect(after.evidence[id as keyof typeof after.evidence]!.masteredAt).toBe(ev!.masteredAt);
    expect(after.evidence.N1!.n).toBeGreaterThan(before.evidence.N1!.n);
  });
  it('replays stored stats only while the evidence map is empty, and still credits by song', () => {
    const empty = createStore(fake(fixture()));
    backfill(empty);
    const n0 = empty.getProgression().evidence.N1!.n;
    const live = createStore(fake(fixture()));
    const jingle = LIBRARY.find((x) => x.id === 'jingle-bells')!;
    live.recordSkillRun(jingle, jingle.notes.map((n, i) => ({
      midi: n.midi, prevMidi: i ? jingle.notes[i - 1]!.midi : null, grade: 'good', cents: 0, wobble: 0, clean: true, dtMs: null, beats: n.beats, firstTry: true, squeak: false,
    })) as never, meta({ stars: 3, date: '2026-11-30' }));
    const liveN = live.getProgression().evidence.N1!.n;
    expect(liveN).toBeLessThan(n0);
    backfill(live);
    const p = live.getProgression();
    expect(p.evidence.N1!.n).toBe(liveN);
    expect(p.evidence.N1!.days).toEqual(['2026-11-30']);
    expect(p.backfilled).toBe(true);
    expect(p.credited.N1).toBe('song');
    expect(Object.keys(p.stamps).length).toBeGreaterThan(0);
    const fresh = createStore(fake(fixture()));
    backfill(fresh);
    expect(fresh.getProgression().credited.N1).toBe('backfill');
  });
  it('does nothing for a non-soprano instrument, leaves backfilled false, and runs once on soprano', () => {
    const store = createStore(fake(fixture()));
    store.setSettings({ instrument: 'alto', features: { instruments: true } });
    backfill(store);
    const p = store.getProgression();
    expect(p.backfilled).toBe(false);
    expect(p.credited).toEqual({});
    expect(p.evidence).toEqual({});
    expect(p.stamps).toEqual({});
    store.setSettings({ instrument: 'soprano' });
    backfill(store);
    expect(store.getProgression().backfilled).toBe(true);
    expect(store.getProgression().credited.N1).toBe('backfill');
  });
});

describe('reviewSong', () => {
  it('is null for station 1', () => {
    expect(reviewSong(1, DATE)).toBeNull();
  });
  it('picks a song from an earlier station and rotates by date', () => {
    const picks = new Set<string>();
    for (let d = 1; d <= 20; d++) {
      const s = reviewSong(8, `2026-12-${String(d).padStart(2, '0')}`)!;
      expect(s).not.toBeNull();
      expect(stationOf(s)).toBeLessThan(8);
      picks.add(s.id);
    }
    expect(picks.size).toBeGreaterThan(3);
    expect(reviewSong(8, DATE)!.id).toBe(reviewSong(8, DATE)!.id);
  });
  it('station 2 reviews the station 1 library song (the exercise fallback applies only while station 1 has none)', () => {
    const s = reviewSong(2, DATE)!;
    expect(s.id).toBe('au-clair-de-la-lune');
    expect(stationOf(s)).toBe(1);
  });
});

import { describe, it, expect } from 'vitest';
import { homeView, showWelcome, stationRows, stationView, stationSongs, intermissionOf } from '../../src/ui/pathModel';
import { STATIONS, stationOf } from '../../src/progress/stations';
import { LIBRARY } from '../../src/library/songs';
import type { Progression } from '../../src/storage/store';
import type { SkillId } from '../../src/progress/skills';

const prog = (o: Partial<Progression> = {}): Progression => ({ evidence: {}, credited: {}, stamps: {}, ignored: [], welcomed: false, backfilled: false, placed: false, earRung: 0, ...o });
const upTo = (n: number): Partial<Progression> => {
  const credited: Progression['credited'] = {};
  const stamps: Progression['stamps'] = {};
  for (const s of STATIONS) if (s.n <= n) { for (const id of s.done as SkillId[]) credited[id] = 'song'; stamps[s.n] = '2026-12-01'; }
  return { credited, stamps };
};

describe('homeView', () => {
  it('maps persona to the home screen', () => {
    expect(homeView(true, 'path')).toBe('path');
    expect(homeView(true, 'explorer')).toBe('explorer');
    expect(homeView(true, 'free')).toBe('plain');
  });
  it('progression off is always the plain list, with no tabs', () => {
    expect(homeView(false, 'path')).toBe('plain');
    expect(homeView(false, 'explorer')).toBe('plain');
  });
});

describe('showWelcome', () => {
  it('shows once, only with progression on', () => {
    expect(showWelcome(true, false, false)).toBe(true);
    expect(showWelcome(true, true, false)).toBe(false);
    expect(showWelcome(false, false, false)).toBe(false);
  });
  it('an automated browser skips the redirect', () => expect(showWelcome(true, false, true)).toBe(false));
});

describe('stationRows', () => {
  it('has 13 rows and marks the first unstamped station as here', () => {
    const rows = stationRows(prog(upTo(2)));
    expect(rows).toHaveLength(13);
    expect(rows.filter((r) => r.here).map((r) => r.n)).toEqual([3]);
    expect(rows.filter((r) => r.stamped).map((r) => r.n)).toEqual([1, 2]);
  });
  it('a new player is at station 1', () => expect(stationRows(prog()).find((r) => r.here)?.n).toBe(1));
  it('nobody is here when every station is done', () => expect(stationRows(prog(upTo(13))).some((r) => r.here)).toBe(false));
  it('song counts add up to the library', () => expect(stationRows(prog()).reduce((a, r) => a + r.songs, 0)).toBe(LIBRARY.length));
});

describe('stationView', () => {
  it('current, done and ahead', () => {
    const p = prog(upTo(2));
    expect(stationView(p, 3)).toMatchObject({ n: 3, current: true, ahead: false, stamped: null });
    expect(stationView(p, 2)).toMatchObject({ current: false, ahead: false, stamped: '2026-12-01' });
    expect(stationView(p, 7)).toMatchObject({ current: false, ahead: true });
  });
  it('a stamp stays after the evidence moves on', () => {
    expect(stationView(prog({ stamps: { 4: '2026-11-01' } }), 4).stamped).toBe('2026-11-01');
  });
});

describe('stationSongs', () => {
  it('lists the songs placed at the station and nothing else', () => {
    for (const n of [1, 2, 5, 12]) for (const s of stationSongs(n)) expect(stationOf(s)).toBe(n);
  });
  it('every library song is on exactly one station', () => {
    const ids = STATIONS.flatMap((s) => stationSongs(s.n).map((x) => x.id));
    expect(ids.sort()).toEqual(LIBRARY.map((s) => s.id).sort());
  });
});

describe('intermissionOf', () => {
  it('every station has one with a route', () => {
    for (const s of STATIONS) expect(intermissionOf(s.n).href).toMatch(/^#\//);
  });
  it('echo goes to the ear screen, air to the needle', () => {
    expect(intermissionOf(1).href).toBe('#/ear');
    expect(intermissionOf(2).href).toMatch(/^#\/air\/\d+$/);
  });
});

describe('end-screen stamp source', () => {
  it('a run that completes station 1 gives newStamps [1]; the next run gives none', async () => {
    const { createStore } = await import('../../src/storage/store');
    const { newStamps, stationExercises } = await import('../../src/progress/stations');
    const store = createStore(null);
    const meta = { mode: 'practice' as const, level: 'medium' as const, tempo: 0, stars: 3, listened: true, date: '2026-12-01' };
    const song = stationExercises(1)[0]!;
    const before = store.getProgression();
    store.recordSkillRun(song, [], meta);
    expect(newStamps(before, store.getProgression())).toEqual([1]);
    const again = store.getProgression();
    store.recordSkillRun(song, [], { ...meta, stars: 1 });
    expect(newStamps(again, store.getProgression())).toEqual([]);
    expect(store.getProgression().stamps[1]).toBe('2026-12-01');
  });
});

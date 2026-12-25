import { describe, it, expect } from 'vitest';
import { defaultFeatures } from '../../src/features';
import { createStore, DRUM_VOLUME_DEFAULT, MAX_PLAYERS, PLAYER_HUES } from '../../src/storage/store';
import { DRUM_VOLUME_CAP } from '../../src/audio/drumConfig';
import { LIBRARY } from '../../src/library/songs';
import { currentInstrument, isOn } from '../../src/features';
import { SOPRANO, INSTRUMENTS } from '../../src/song/instruments';
import type { Song, Result } from '../../src/song/types';

function fake(opts: { throwOnSet?: boolean } = {}): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => {
      if (opts.throwOnSet) throw new DOMException('full', 'QuotaExceededError');
      m.set(k, v);
    },
  };
}
const song = (id: string, createdAt: number): Song => ({
  id, title: id, bpm: 100, notes: [{ midi: 67, beat: 0, beats: 1 }], timeSig: [4, 4], pickupBeats: 0, keySig: 0,
  source: 'recorded', createdAt,
});
const res = (firstTry: number, stars: 1 | 2 | 3 = 2): Result => ({ stars, firstTry, total: 10, streak: 3 });

describe('store', () => {
  it('lists library first, then saved newest first, and persists', () => {
    const st = fake();
    const s = createStore(st);
    s.saveSong(song('a', 1));
    s.saveSong(song('b', 2));
    const ids = s.listSongs().map((x) => x.id);
    expect(ids.slice(0, LIBRARY.length)).toEqual(LIBRARY.map((x) => x.id));
    expect(ids.slice(LIBRARY.length)).toEqual(['b', 'a']);
    expect(createStore(st).listSongs().map((x) => x.id)).toContain('a');
    expect(s.persistent).toBe(true);
  });

  it('deletes a saved song', () => {
    const s = createStore(fake());
    s.saveSong(song('a', 1));
    s.deleteSong('a');
    expect(s.listSongs().map((x) => x.id)).not.toContain('a');
  });

  it('deleting a song removes everything stored for its id and nothing for others', () => {
    const st = fake();
    const s = createStore(st);
    s.saveSong(song('a', 1));
    s.saveSong(song('b', 2));
    for (const id of ['a', 'b']) {
      s.setTranspose(id, 2);
      s.markPhraseLearned(id, 1);
      s.setPhraseStreak(id, 0, 1);
      s.setGoals([id]);
      s.recordWeekly(id, '2026-11-30', 'easy', 0.5);
    }
    s.deleteSong('a');
    const r = createStore(st);
    expect(r.getTranspose('a')).toBe(0);
    expect(r.getPhraseProgress('a')).toEqual([]);
    expect(r.getPhraseStreak('a', 0)).toBe(0);
    expect(r.getWeekly('a')).toEqual([]);
    expect(r.getTranspose('b')).toBe(2);
    expect(r.getPhraseProgress('b')).toEqual([false, true]);
    expect(r.getPhraseStreak('b', 0)).toBe(1);
    expect(r.getWeekly('b')).toHaveLength(1);
  });

  it('tracks progress: best only improves, improvedBy vs last', () => {
    const st = fake();
    const s = createStore(st);
    expect(s.getProgress('a', 'practice')).toBeUndefined();
    expect(s.recordResult('a', 'practice', res(5)).improvedBy).toBe(0);
    expect(s.recordResult('a', 'practice', res(8, 3)).improvedBy).toBe(3);
    expect(s.recordResult('a', 'practice', res(6)).improvedBy).toBe(0);
    const p = createStore(st).getProgress('a', 'practice');
    expect(p?.best.firstTry).toBe(8);
    expect(p?.last.firstTry).toBe(6);
    expect(p?.plays).toBe(3);
    expect(s.getProgress('a', 'playalong')).toBeUndefined();
  });

  it('works in memory with null storage', () => {
    const s = createStore(null);
    expect(s.persistent).toBe(false);
    s.saveSong(song('a', 1));
    expect(s.listSongs().map((x) => x.id)).toContain('a');
  });

  it('survives a quota error and marks non-persistent', () => {
    const s = createStore(fake({ throwOnSet: true }));
    expect(() => s.saveSong(song('a', 1))).not.toThrow();
    expect(s.persistent).toBe(false);
    expect(s.listSongs().map((x) => x.id)).toContain('a');
  });

  it('treats corrupt JSON as an empty store', () => {
    const st = fake();
    st.setItem('flute-hero.v1', '{not json');
    const s = createStore(st);
    expect(s.listSongs()).toHaveLength(LIBRARY.length);
    expect(() => s.saveSong(song('a', 1))).not.toThrow();
  });
  it('drops malformed entries instead of throwing', () => {
    const st = fake();
    const good = { ...song('ok', 5), notes: [{ midi: 67, beat: 0, beats: 1 }] };
    const badBpm = { ...good, id: 'bad', bpm: 0 };
    const goodProgress = { best: res(5), last: res(5), plays: 1 };
    st.setItem('flute-hero.v1', JSON.stringify({
      songs: [null, 3, badBpm, good],
      progress: { 'ok:practice': goodProgress, 'x:practice': null, 'y:practice': { plays: 'a' } },
    }));
    const s = createStore(st);
    expect(s.listSongs().filter((x) => x.source === 'recorded').map((x) => x.id)).toEqual(['ok']);
    expect(s.getProgress('ok', 'practice')).toEqual(goodProgress);
    expect(s.getProgress('x', 'practice')).toBeUndefined();
    expect(s.getProgress('y', 'practice')).toBeUndefined();
  });

  describe('v2 fields', () => {
    const run = (score: number, tempo = 1) => ({ score, stars: 2 as const, date: '2026-11-30', perfect: 1, great: 1, good: 1, tempo });
    it('a v1 blob keeps songs and progress and defaults the rest', () => {
      const st = fake();
      const prog = { best: res(8), last: res(7), plays: 3 };
      st.setItem('flute-hero.v1', JSON.stringify({ songs: [song('mine', 5)], progress: { 'mine:practice': prog } }));
      const s = createStore(st);
      expect(s.listSongs().some((x) => x.id === 'mine')).toBe(true);
      expect(s.getProgress('mine', 'practice')).toEqual(prog);
      expect(s.getSettings()).toEqual({ staff: true, marchClick: false, latencyMs: 0, goal: { minutes: 10, days: 5 }, theme: 'default', instrument: 'soprano', pianoCents: null, drumVolume: DRUM_VOLUME_DEFAULT, headphones: false, persona: 'free', features: defaultFeatures() });
      expect(s.getThemes()).toEqual(['default']);
      expect(s.getLevel('mine')).toBe('easy');
      expect(s.getRuns('mine', 'hard')).toEqual([]);
      expect(s.getMastery('mine', 'hard')).toBe(0);
      expect(s.getPracticeSeconds()).toEqual({});
      expect(s.offerShown('mine', 'easy')).toBe(false);
    });
    it('records runs, ranks them and persists', () => {
      const st = fake();
      const s = createStore(st);
      expect(s.recordRun('a', 'hard', run(100), 0.6, 1)).toEqual({ rank: 1, masteryRose: 0.6 });
      expect(s.recordRun('a', 'hard', run(50), 0.4, 1)).toEqual({ rank: 2, masteryRose: 0 });
      expect(s.getMastery('a', 'hard')).toBe(0.6);
      const s2 = createStore(st);
      expect(s2.getRuns('a', 'hard').map((r) => r.score)).toEqual([100, 50]);
      expect(s2.getMastery('a', 'hard')).toBe(0.6);
    });
    it('sorts loaded runs before cutting, and getRuns returns a copy', () => {
      const st = fake();
      const s = createStore(st);
      for (const sc of [10, 20, 30, 40, 50]) s.recordRun('a', 'hard', run(sc), 0.1, 1);
      const raw = JSON.parse(st.getItem(st.key(0)!)!);
      raw.runs['a:hard'] = [...raw.runs['a:hard']].reverse().concat({ ...raw.runs['a:hard'][0], score: 99 });
      st.setItem(st.key(0)!, JSON.stringify(raw));
      const t = createStore(st);
      expect(t.getRuns('a', 'hard').map((r) => r.score)).toEqual([99, 50, 40, 30, 20]);
      t.getRuns('a', 'hard').length = 0;
      expect(t.getRuns('a', 'hard')).toHaveLength(5);
    });
    it('ignores an invalid goal', () => {
      const s = createStore(fake());
      s.setSettings({ goal: { minutes: 7, days: 9 } as never });
      expect(s.getSettings().goal).toEqual({ minutes: 10, days: 5 });
    });
    it('a slow run on Hard changes nothing', () => {
      const s = createStore(fake());
      expect(s.recordRun('a', 'hard', run(999, 0.5), 1, 1)).toEqual({ rank: null, masteryRose: 0 });
      expect(s.getRuns('a', 'hard')).toEqual([]);
      expect(s.getMastery('a', 'hard')).toBe(0);
    });
    it('settings, themes, offers, practice seconds and levels round-trip', () => {
      const st = fake();
      const s = createStore(st);
      s.setLevel('a', 'medium');
      s.addPracticeSeconds('2026-11-30', 60);
      s.addPracticeSeconds('2026-11-30', 30);
      s.unlockTheme('hav');
      s.setSettings({ staff: false, marchClick: true, latencyMs: 999, goal: { minutes: 15, days: 3 }, theme: 'hav' });
      s.markOffer('a', 'easy');
      const t = createStore(st);
      expect(t.getLevel('a')).toBe('medium');
      expect(t.getPracticeSeconds()).toEqual({ '2026-11-30': 90 });
      expect(t.getThemes()).toEqual(['default', 'hav']);
      expect(t.getSettings()).toEqual({ staff: false, marchClick: true, latencyMs: 150, goal: { minutes: 15, days: 3 }, theme: 'hav', instrument: 'soprano', pianoCents: null, drumVolume: DRUM_VOLUME_DEFAULT, headphones: false, persona: 'free', features: defaultFeatures() });
      expect(t.offerShown('a', 'easy')).toBe(true);
    });
    it('drops malformed v2 entries and defaults them', () => {
      const st = fake();
      st.setItem('flute-hero.v1', JSON.stringify({
        songs: [], progress: {},
        levels: { a: 'expert', b: 'hard' },
        runs: { 'a:hard': [run(1), { score: 'x' }], 'b:hard': 'nope' },
        mastery: { 'a:hard': 'x', 'b:hard': 0.5 },
        themes: { unlocked: ['hav', 'nonsuch', 7], active: 'skog' },
        goal: { minutes: 7, days: 9 },
        settings: { staff: 'yes', latencyMs: 'x' },
        practiceSeconds: { '2026-11-30': -5, '2026-12-01': 60 },
        offers: { 'a:easy': true, 'b:easy': 1 },
      }));
      const s = createStore(st);
      expect(s.getLevel('a')).toBe('easy');
      expect(s.getLevel('b')).toBe('hard');
      expect(s.getRuns('a', 'hard')).toHaveLength(1);
      expect(s.getRuns('b', 'hard')).toEqual([]);
      expect(s.getMastery('a', 'hard')).toBe(0);
      expect(s.getMastery('b', 'hard')).toBe(0.5);
      expect(s.getThemes()).toEqual(['default', 'hav']);
      expect(s.getSettings()).toEqual({ staff: true, marchClick: false, latencyMs: 0, goal: { minutes: 10, days: 5 }, theme: 'default', instrument: 'soprano', pianoCents: null, drumVolume: DRUM_VOLUME_DEFAULT, headphones: false, persona: 'free', features: defaultFeatures() });
      expect(s.getPracticeSeconds()).toEqual({ '2026-12-01': 60 });
      expect(s.offerShown('a', 'easy')).toBe(true);
      expect(s.offerShown('b', 'easy')).toBe(false);
    });
  });
});

describe('lastThemeUnlockWeek', () => {
  it('defaults to null, persists, and ignores a malformed stored value', () => {
    const st = fake();
    const s = createStore(st);
    expect(s.getLastThemeUnlockWeek()).toBeNull();
    s.setLastThemeUnlockWeek('2026-11-30');
    expect(createStore(st).getLastThemeUnlockWeek()).toBe('2026-11-30');
    const bad = fake();
    bad.setItem('flute-hero.v1', JSON.stringify({ lastThemeUnlockWeek: 42 }));
    expect(createStore(bad).getLastThemeUnlockWeek()).toBeNull();
  });
});

describe('run stats', () => {
  const st = (midi: number) => ({ midi, prevMidi: null, grade: 'perfect' as const, cents: 0, wobble: 1, clean: true, dtMs: 0, beats: 1, firstTry: true });
  it('keeps the last 10 runs and persists them', () => {
    const storage = fake();
    const s = createStore(storage);
    for (let i = 0; i < 12; i++) s.addRunStats('a', [st(60 + i)]);
    const runs = createStore(storage).getRunStats('a');
    expect(runs).toHaveLength(10);
    expect(runs[0]![0]!.midi).toBe(62);
    expect(runs[9]![0]!.midi).toBe(71);
  });
  it('old data without stats loads unchanged; junk stats are dropped', () => {
    const storage = fake();
    storage.setItem('flute-hero.v1', JSON.stringify({ levels: { a: 'hard' } }));
    expect(createStore(storage).getRunStats('a')).toEqual([]);
    expect(createStore(storage).getLevel('a')).toBe('hard');
    storage.setItem('flute-hero.v1', JSON.stringify({ noteStats: { a: [[{ midi: 'x' }], [st(60)]] } }));
    expect(createStore(storage).getRunStats('a')).toEqual([[st(60)]]);
  });
  it('stats saved before firstTry existed load as firstTry true', () => {
    const storage = fake();
    const { firstTry: _drop, ...old } = st(60);
    storage.setItem('flute-hero.v1', JSON.stringify({ noteStats: { a: [[old]] } }));
    expect(createStore(storage).getRunStats('a')).toEqual([[st(60)]]);
  });
});

describe('instrument setting', () => {
  const KEY = 'flute-hero.v1';
  const stored = (v: string): Storage => { const st = fake(); st.setItem(KEY, v); return st; };
  it('instrument defaults to soprano', () => {
    expect(createStore(null).getSettings().instrument).toBe('soprano');
  });
  it('instrument round-trips', () => {
    const st = fake();
    createStore(st).setSettings({ instrument: 'tenor' });
    expect(createStore(st).getSettings().instrument).toBe('tenor');
  });
  it('setSettings ignores an invalid instrument id', () => {
    const s = createStore(null);
    s.setSettings({ instrument: 'alto' });
    s.setSettings({ instrument: 'bass' as never });
    expect(s.getSettings().instrument).toBe('alto');
  });
  it('invalid stored instrument loads as soprano', () => {
    for (const bad of ['"bass"', '3']) {
      const s = createStore(stored(`{"settings":{"staff":true,"latencyMs":0,"instrument":${bad}}}`));
      expect(s.getSettings().instrument).toBe('soprano');
    }
  });
  it('a pre-plan blob loads unchanged', () => {
    const s = createStore(stored('{"settings":{"staff":false,"latencyMs":40,"features":{"tone":false}}}'));
    const g = s.getSettings();
    expect(g.instrument).toBe('soprano');
    expect(g.staff).toBe(false);
    expect(g.latencyMs).toBe(40);
    expect(g.features.tone).toBe(false);
    expect(g.features.instruments).toBe(true);
  });
  it('currentInstrument follows the setting, and is soprano when the feature is off', () => {
    const s = createStore(null);
    s.setSettings({ instrument: 'tenor' });
    expect(currentInstrument(s)).toBe(INSTRUMENTS.tenor);
    s.setSettings({ features: { instruments: false } });
    expect(currentInstrument(s)).toBe(SOPRANO);
  });
});

describe('saveSong validation', () => {
  it('refuses a song that would not reload, and stores nothing', () => {
    const st = fake();
    const s = createStore(st);
    const bad = { ...song('bad', 1), notes: [{ midi: 89, beat: 0, beats: 1 }] };
    expect(s.saveSong(bad)).toBe(false);
    expect(s.listSongs().some((x) => x.id === 'bad')).toBe(false);
    expect(s.saveSong(song('ok', 2))).toBe(true);
  });
});

describe('store: phrase progress', () => {
  it('keeps learned phrases and streaks across a reload', () => {
    const st = fake();
    const a = createStore(st);
    expect(a.getPhraseProgress('s')).toEqual([]);
    a.markPhraseLearned('s', 2);
    a.setPhraseStreak('s', 0, 1);
    const b = createStore(st);
    expect(b.getPhraseProgress('s')).toEqual([false, false, true]);
    expect(b.getPhraseStreak('s', 0)).toBe(1);
    expect(b.getPhraseStreak('s', 1)).toBe(0);
  });
  it('loads an old blob without phrase fields, and drops junk', () => {
    const st = fake();
    st.setItem('flute-hero.v1', JSON.stringify({ songs: [], progress: {} }));
    expect(createStore(st).getPhraseProgress('s')).toEqual([]);
    st.setItem('flute-hero.v1', JSON.stringify({ phrases: { s: [true, 'x', 1] }, phraseStreaks: { 's:0': 'x', 's:1': 1 } }));
    const c = createStore(st);
    expect(c.getPhraseProgress('s')).toEqual([true, false, false]);
    expect(c.getPhraseStreak('s', 0)).toBe(0);
    expect(c.getPhraseStreak('s', 1)).toBe(1);
  });
  it('ignores a bad index', () => {
    const c = createStore(null);
    c.markPhraseLearned('s', -1);
    c.markPhraseLearned('s', 1.5);
    expect(c.getPhraseProgress('s')).toEqual([]);
  });
});

describe('drum settings', () => {
  it('default to a volume under the cap and headphones off', () => {
    const s = createStore(null).getSettings();
    expect(s.drumVolume).toBe(DRUM_VOLUME_DEFAULT);
    expect(DRUM_VOLUME_DEFAULT).toBeLessThanOrEqual(DRUM_VOLUME_CAP);
    expect(s.headphones).toBe(false);
  });
  it('clamp drumVolume to 0..cap on set and on load, and persist headphones', () => {
    const st = fake();
    const a = createStore(st);
    a.setSettings({ drumVolume: 99 });
    expect(a.getSettings().drumVolume).toBe(DRUM_VOLUME_CAP);
    a.setSettings({ drumVolume: -3 });
    expect(a.getSettings().drumVolume).toBe(0);
    a.setSettings({ drumVolume: DRUM_VOLUME_CAP / 2, headphones: true });
    const b = createStore(st);
    expect(b.getSettings().drumVolume).toBe(DRUM_VOLUME_CAP / 2);
    expect(b.getSettings().headphones).toBe(true);
    st.setItem('flute-hero.v1', JSON.stringify({ settings: { drumVolume: 50, headphones: 'yes' } }));
    const c = createStore(st).getSettings();
    expect(c.drumVolume).toBe(DRUM_VOLUME_CAP);
    expect(c.headphones).toBe(false);
  });
  it('an old blob without the fields loads the defaults', () => {
    const st = fake();
    st.setItem('flute-hero.v1', JSON.stringify({ settings: { staff: false } }));
    const s = createStore(st).getSettings();
    expect(s.drumVolume).toBe(DRUM_VOLUME_DEFAULT);
    expect(s.headphones).toBe(false);
  });
});

describe('persona and progression slice', () => {
  const KEY = 'flute-hero.v1';
  const stored = (v: string): Storage => { const st = fake(); st.setItem(KEY, v); return st; };
  it('persona defaults to free and round-trips', () => {
    expect(createStore(null).getSettings().persona).toBe('free');
    const st = fake();
    createStore(st).setSettings({ persona: 'explorer' });
    expect(createStore(st).getSettings().persona).toBe('explorer');
  });
  it('an invalid persona is ignored on set and loads as free', () => {
    const s = createStore(null);
    s.setSettings({ persona: 'path' });
    s.setSettings({ persona: 'boss' as never });
    expect(s.getSettings().persona).toBe('path');
    expect(createStore(stored('{"settings":{"staff":true,"latencyMs":0,"persona":"boss"}}')).getSettings().persona).toBe('free');
  });
  it('isOn progression is true by default', () => {
    expect(isOn(createStore(null), 'progression')).toBe(true);
  });
  it('P1 hits round-trip; a malformed p1 drops that entry alone; a blob without p1 loads', () => {
    const st = fake();
    createStore(st).updateProgression((p) => {
      p.evidence.P1 = { recent: '1', n: 1, days: ['2026-12-01'], p1: [{ date: '2026-12-01', songId: 'a' }] };
    });
    expect(createStore(st).getProgression().evidence.P1?.p1).toEqual([{ date: '2026-12-01', songId: 'a' }]);
    const bad = '{"progression":{"evidence":{"P1":{"recent":"1","n":1,"days":[],"p1":[{"date":"x","songId":3}]},"N1":{"recent":"1","n":1,"days":[]}}}}';
    const loaded = createStore(stored(bad)).getProgression();
    expect(loaded.evidence.P1).toBeUndefined();
    expect(loaded.evidence.N1?.n).toBe(1);
  });
  it('progression round-trips through updateProgression', () => {
    const st = fake();
    createStore(st).updateProgression((p) => {
      p.evidence.N1 = { recent: '1101', n: 4, days: ['2026-12-01'] };
      p.credited.N1 = 'song';
      p.stamps[3] = '2026-12-01';
      p.welcomed = true;
    });
    const p = createStore(st).getProgression();
    expect(p.evidence.N1).toEqual({ recent: '1101', n: 4, days: ['2026-12-01'] });
    expect(p.credited.N1).toBe('song');
    expect(p.stamps[3]).toBe('2026-12-01');
    expect(p.welcomed).toBe(true);
    expect(p.backfilled).toBe(false);
  });
  it('a malformed progression slice loads as defaults', () => {
    for (const bad of ['"x"', '[1]', '7', 'null', '{"evidence":5,"credited":[],"stamps":"a","welcomed":"yes"}']) {
      const p = createStore(stored(`{"progression":${bad}}`)).getProgression();
      expect(p).toEqual({ evidence: {}, credited: {}, stamps: {}, ignored: [], welcomed: false, backfilled: false, placed: false, earRung: 0 });
    }
  });
  it('the ear rung persists, defaults to 0 and rejects bad values', () => {
    const st = stored('{}');
    const s1 = createStore(st);
    expect(s1.getProgression().earRung).toBe(0);
    s1.updateProgression((p) => { p.earRung = 5; });
    expect(createStore(st).getProgression().earRung).toBe(5);
    for (const bad of ['-1', '8', '2.5', '"3"', 'null']) {
      expect(createStore(stored(`{"progression":{"earRung":${bad}}}`)).getProgression().earRung).toBe(0);
    }
  });
  it('a malformed entry is dropped alone', () => {
    const p = createStore(stored('{"progression":{"evidence":{"A":{"recent":"x","n":1,"days":[]},"B":{"recent":"1","n":1,"days":["2026-12-01"]}}}}')).getProgression();
    expect(Object.keys(p.evidence)).toEqual(['B']);
  });
  it('prototype keys in the evidence map are ignored', () => {
    const ev = '{"recent":"1","n":1,"days":["2026-12-01"]}';
    const p = createStore(stored(`{"progression":{"evidence":{"__proto__":${ev},"constructor":${ev},"prototype":${ev},"B":${ev}}}}`)).getProgression();
    expect(Object.keys(p.evidence)).toEqual(['B']);
    expect(Object.getPrototypeOf(p.evidence)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).recent).toBeUndefined();
  });
  it('a v1 blob without the slice loads unchanged', () => {
    const s = createStore(stored('{"songs":[],"settings":{"staff":false,"latencyMs":40}}'));
    expect(s.getSettings().staff).toBe(false);
    expect(s.getSettings().latencyMs).toBe(40);
    expect(s.getProgression().welcomed).toBe(false);
  });
  it('getProgression returns a copy', () => {
    const s = createStore(null);
    s.getProgression().stamps[1] = '2026-12-01';
    expect(s.getProgression().stamps).toEqual({});
  });
});

describe('players and together runs', () => {
  const run = (score: number) => ({ score, stars: 2 as const, date: '2026-12-01', perfect: 1, great: 1, good: 1, tempo: 1 });
  const guest = (id: string, instrument: 'soprano' | 'alto' | 'tenor' = 'soprano') => ({ id, initial: 'B', hue: PLAYER_HUES[1]!, instrument });

  it('player hues lie within 35-299', () => {
    expect(PLAYER_HUES.length).toBe(MAX_PLAYERS);
    for (const h of PLAYER_HUES) { expect(h).toBeGreaterThanOrEqual(35); expect(h).toBeLessThanOrEqual(299); }
  });
  it('an empty store has the single default player', () => {
    const s = createStore(null);
    expect(s.getPlayers()).toEqual([{ id: 'me', initial: 'A', hue: PLAYER_HUES[0], instrument: 'soprano' }]);
  });
  it('setPlayers keeps at most 6 entries', () => {
    const s = createStore(null);
    s.setPlayers([s.getPlayers()[0]!, ...Array.from({ length: 7 }, (_, i) => guest(`p-${i}`))]);
    expect(s.getPlayers().length).toBe(MAX_PLAYERS);
  });
  it('setPlayers without me first restores it first', () => {
    const s = createStore(null);
    s.setPlayers([guest('p-abc123'), guest('p-def456')]);
    const ids = s.getPlayers().map((p) => p.id);
    expect(ids[0]).toBe('me');
    expect(ids).toContain('p-abc123');
  });
  it('player 1 follows settings.instrument', () => {
    const s = createStore(null);
    s.setSettings({ instrument: 'alto' });
    expect(s.getPlayers()[0]!.instrument).toBe('alto');
  });
  it('reports every instrument as soprano when the instruments feature is off', () => {
    const s = createStore(null);
    s.setPlayers([s.getPlayers()[0]!, guest('p-abc123', 'alto')]);
    s.setSettings({ instrument: 'alto', features: { instruments: false } });
    expect(s.getPlayers().every((p) => p.instrument === 'soprano')).toBe(true);
  });
  it('malformed players load as the default', () => {
    const bads: unknown[] = ['x', 7, [{ id: 'me', initial: 'A', hue: 100, instrument: 'kazoo' }],
      [{ id: 'me', initial: 'A', hue: 0, instrument: 'soprano' }]];
    for (const bad of bads) {
      const st = fake();
      st.setItem('flute-hero.v1', JSON.stringify({ players: bad }));
      expect(createStore(st).getPlayers()).toEqual([{ id: 'me', initial: 'A', hue: PLAYER_HUES[0], instrument: 'soprano' }]);
    }
  });
  it('players persist across a reload', () => {
    const st = fake();
    const s = createStore(st);
    s.setPlayers([s.getPlayers()[0]!, guest('p-abc123', 'alto')]);
    expect(createStore(st).getPlayers().map((p) => p.id)).toEqual(['me', 'p-abc123']);
  });
  it('a guest together run leaves solo runs, mastery and weekly unchanged', () => {
    const s = createStore(null);
    const r = s.recordTogetherRun('grenadiers', 'easy', 'p-abc123', run(500));
    expect(r.rank).toBe(1);
    expect(s.getTogetherRuns('grenadiers', 'easy', 'p-abc123').length).toBe(1);
    expect(s.getTogetherRuns('grenadiers', 'easy', 'p-other')).toEqual([]);
    expect(s.getRuns('grenadiers', 'easy')).toEqual([]);
    expect(s.getMastery('grenadiers', 'easy')).toBe(0);
    expect(s.getWeekly('grenadiers')).toEqual([]);
  });
  it('an edit drops only its invalid entries', () => {
    const s = createStore(null);
    s.setPlayers([s.getPlayers()[0]!, { ...guest('p-bad'), hue: 0 }, guest('p-two')]);
    expect(s.getPlayers().map((p) => p.id)).toEqual(['me', 'p-two']);
  });
  it('with instruments off, an edit keeps a guest\'s stored instrument', () => {
    const s = createStore(null);
    s.setPlayers([s.getPlayers()[0]!, guest('p-alt', 'alto')]);
    s.setSettings({ features: { instruments: false } as never });
    s.setPlayers(s.getPlayers()); // the UI round-trips the soprano view
    s.setSettings({ features: { instruments: true } as never });
    expect(s.getPlayers()[1]!.instrument).toBe('alto');
  });
  it('rejects guest ids that would collide with Team runs or break keys', () => {
    const s = createStore(null);
    s.setPlayers([s.getPlayers()[0]!, guest('team'), guest('a:b'), guest('p-ok')]);
    expect(s.getPlayers().map((p) => p.id)).toEqual(['me', 'p-ok']);
  });
  it('duplicates, a guest list without me, null and [] all normalise', () => {
    const s = createStore(null);
    s.setPlayers([guest('p-1'), { ...s.getPlayers()[0]!, initial: 'Z' }, guest('p-1'), { ...s.getPlayers()[0]!, initial: 'Y' }]);
    expect(s.getPlayers().map((p) => `${p.id}/${p.initial}`)).toEqual(['me/Z', 'p-1/B']);
    s.setPlayers(null as never);
    expect(s.getPlayers().map((p) => p.id)).toEqual(['me']);
    s.setPlayers([]);
    expect(s.getPlayers().map((p) => p.id)).toEqual(['me']);
  });
  it('togetherRuns keys must be song:level:player', () => {
    const st = fake();
    st.setItem('flute-hero.v1', JSON.stringify({ togetherRuns: { 'a:easy:team': [run(5)], 'junk': [run(5)], 'a:loud:team': [run(5)] } }));
    expect(Object.keys((createStore(st) as unknown as { getTogetherRuns: (a: string, b: string, c: string) => unknown[] }).getTogetherRuns('a', 'easy', 'team'))).toHaveLength(1);
    expect(createStore(st).getTogetherRuns('junk' as never, 'easy', 'team')).toEqual([]);
  });
  it('ladder runs persist under harmony-H1 .. harmony-H4, apart from the lanes mode (harmony)', () => {
    const st = fake();
    const s = createStore(st);
    s.recordTogetherRun('a', 'easy', 'harmony-H1', run(10));
    s.recordTogetherRun('a', 'easy', 'harmony', run(20));
    expect(createStore(st).getTogetherRuns('a', 'easy', 'harmony-H1').map((r) => r.score)).toEqual([10]);
    expect(createStore(st).getTogetherRuns('a', 'easy', 'harmony').map((r) => r.score)).toEqual([20]);
  });
  it('together runs keep the top N, sorted, and persist', () => {
    const st = fake();
    const s = createStore(st);
    for (let i = 0; i < 12; i++) s.recordTogetherRun('a', 'easy', 'team', run(i * 10));
    const top = s.getTogetherRuns('a', 'easy', 'team');
    expect(top.length).toBe(5); // TOP_N
    expect(top[0]!.score).toBe(110);
    expect(createStore(st).getTogetherRuns('a', 'easy', 'team')).toEqual(top);
  });
  it('a malformed togetherRuns slice loads as empty, a good entry survives', () => {
    const st = fake();
    st.setItem('flute-hero.v1', JSON.stringify({ togetherRuns: { 'a:easy:team': [run(5), { score: 'x' }], 'b:easy:team': 'no' } }));
    const s = createStore(st);
    expect(s.getTogetherRuns('a', 'easy', 'team').length).toBe(1);
    expect(s.getTogetherRuns('b', 'easy', 'team')).toEqual([]);
    st.setItem('flute-hero.v1', JSON.stringify({ togetherRuns: 5 }));
    expect(createStore(st).getTogetherRuns('a', 'easy', 'team')).toEqual([]);
  });
  it('a v1 blob without the new slices loads unchanged', () => {
    const st = fake();
    st.setItem('flute-hero.v1', JSON.stringify({ songs: [song('mine', 5)] }));
    const s = createStore(st);
    expect(s.listSongs().some((x) => x.id === 'mine')).toBe(true);
    expect(s.getPlayers().length).toBe(1);
    expect(s.getTogetherRuns('mine', 'easy', 'team')).toEqual([]);
  });
});

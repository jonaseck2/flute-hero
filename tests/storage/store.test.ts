import { describe, it, expect } from 'vitest';
import { createStore } from '../../src/storage/store';
import { LIBRARY } from '../../src/library/songs';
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
});

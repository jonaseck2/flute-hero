import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { INSTRUMENTS } from '../../src/song/instruments';
import { bestKey, effectiveSong, rangeOf, totalShift, transposeSong } from '../../src/song/transpose';
import { createStore } from '../../src/storage/store';
import type { Song } from '../../src/song/types';

const mk = (midis: number[], keySig = 0): Song => ({
  id: 't', title: 't', bpm: 100, notes: midis.map((m, i) => ({ midi: m, beat: i, beats: 1 })), timeSig: [4, 4],
  pickupBeats: 0, keySig, source: 'recorded', createdAt: 0,
});
const R = { low: 60, high: 86 };
function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
}

describe('transposeSong', () => {
  it('moves notes and the key signature by 7k', () => {
    const up = transposeSong(mk([60, 64], 0), 2);
    expect(up.notes.map((n) => n.midi)).toEqual([62, 66]);
    expect(up.keySig).toBe(2);
    expect(transposeSong(mk([65], -1), -5).keySig).toBe(0);
    expect(transposeSong(mk([65], 0), 0).keySig).toBe(0);
  });
  it('wraps into -6..6 and prefers flats at 6 when moving down', () => {
    expect(transposeSong(mk([65], 0), 6).keySig).toBe(6);
    expect(transposeSong(mk([65], 0), -6).keySig).toBe(-6);
    expect(transposeSong(mk([65], 0), 5).keySig).toBe(-1);
  });
  it('does not change the input', () => {
    const s = mk([60]);
    transposeSong(s, 3);
    expect(s.notes[0]!.midi).toBe(60);
  });
});

describe('bestKey', () => {
  it('returns 0 for every library song already in range', () => {
    for (const s of LIBRARY) expect(bestKey(s, R), s.id).toBe(0);
  });
  it('finds an in-range key for a song 5 semitones too high', () => {
    const hi = mk([80, 84, 88, 91], 0);
    const k = bestKey(hi, R);
    expect(k).not.toBeNull();
    const t = transposeSong(hi, k!);
    expect(Math.max(...t.notes.map((n) => n.midi))).toBeLessThanOrEqual(86);
    expect(Math.min(...t.notes.map((n) => n.midi))).toBeGreaterThanOrEqual(60);
  });
  it('prefers the key with fewer accidentals', () => {
    // C major tune at 84..91; -5 gives G..C (0 sharps for F-major shape?) check: result has |keySig| minimal among fits.
    const s = mk([86, 88, 89, 91], 0);
    const k = bestKey(s, R)!;
    const sig = Math.abs(transposeSong(s, k).keySig);
    for (let j = -12; j <= 12; j++) {
      const t = transposeSong(s, j);
      if (Math.min(...t.notes.map((n) => n.midi)) >= 60 && Math.max(...t.notes.map((n) => n.midi)) <= 86) expect(sig).toBeLessThanOrEqual(Math.abs(t.keySig));
    }
  });
  it('is null when the song spans more than the range allows', () => {
    expect(bestKey(mk([60, 87]), R)).toBeNull();
    expect(bestKey(mk([55, 86]), R)).toBeNull();
  });
  it('follows the range given (alto 65-91)', () => {
    expect(bestKey(mk([90, 91]), rangeOf(INSTRUMENTS.alto))).toBe(0);
    expect(bestKey(mk([62, 70]), rangeOf(INSTRUMENTS.alto))).not.toBe(0);
  });
});

describe('store transpose', () => {
  it('round trips, clamps and ignores non-integers', () => {
    const st = fakeStorage();
    const a = createStore(st);
    expect(a.getTranspose('x')).toBe(0);
    a.setTranspose('x', 3);
    a.setTranspose('y', 99);
    a.setTranspose('z', 1.5);
    expect(createStore(st).getTranspose('x')).toBe(3);
    expect(createStore(st).getTranspose('y')).toBe(12);
    expect(createStore(st).getTranspose('z')).toBe(0);
    a.setTranspose('x', 0);
    expect(createStore(st).getTranspose('x')).toBe(0);
  });
  it('loads an old blob without transposes', () => {
    const st = fakeStorage();
    st.setItem('flute-hero.v1', JSON.stringify({ songs: [], progress: {} }));
    expect(createStore(st).getTranspose('x')).toBe(0);
  });
  it('drops a bad stored value', () => {
    const st = fakeStorage();
    st.setItem('flute-hero.v1', JSON.stringify({ transposes: { a: 'x', b: 40, c: 2 } }));
    const s = createStore(st);
    expect([s.getTranspose('a'), s.getTranspose('b'), s.getTranspose('c')]).toEqual([0, 0, 2]);
  });
});

describe('effectiveSong and total shift', () => {
  it('moves by the stored shift, keeps the id, and is off with the feature', () => {
    const s = createStore(fakeStorage());
    const song = LIBRARY[0]!;
    s.setTranspose(song.id, 2);
    const e = effectiveSong(s, song);
    expect(e.id).toBe(song.id);
    expect(e.notes[0]!.midi).toBe(song.notes[0]!.midi + 2);
    s.setSettings({ features: { transpose: false } });
    expect(effectiveSong(s, song)).toBe(song);
  });
  it('composes the user shift with the instrument fit', () => {
    const s = createStore(fakeStorage());
    const song = mk([84, 86]);
    s.setTranspose('t', 3); // 87, 89: out of soprano range, fit moves it down an octave
    expect(totalShift(s, song, INSTRUMENTS.soprano)).toBe(3 - 12);
  });
});

describe('import fallback', () => {
  it('moves a 25-semitone line into 60-86 by a key shift when no octave fits', async () => {
    const { toImportedSong } = await import('../../src/entry/importSong');
    const midis = [50, 62, 75];
    const line = { label: 'x', noteCount: 3, bpm: 100, timeSig: [4, 4] as [4, 4], keySig: 0, notes: midis.map((m, i) => ({ midi: m, startQ: i, lenQ: 1 })) };
    const got = toImportedSong(line, 'x', 'midi');
    expect(got).not.toBeNull();
    const lo = Math.min(...got!.notes.map((n) => n.midi));
    expect(lo).toBeGreaterThanOrEqual(60);
    expect(Math.max(...got!.notes.map((n) => n.midi))).toBeLessThanOrEqual(86);
    expect(got!.notes[1]!.midi - got!.notes[0]!.midi).toBe(12);
  });
});

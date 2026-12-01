import { describe, it, expect } from 'vitest';
import { encodeSong, decodeSong } from '../../src/share/codec';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';

const base = (over: Partial<Song>): Song => ({
  id: 'x', title: 'T', bpm: 100, notes: [], timeSig: [4, 4], pickupBeats: 0,
  keySig: 0, source: 'recorded', createdAt: 1, ...over,
});

function expectSame(a: Song, b: Song | null) {
  expect(b).not.toBeNull();
  if (!b) return;
  expect(b.title).toBe(a.title);
  expect(b.bpm).toBe(a.bpm);
  expect(b.timeSig).toEqual(a.timeSig);
  expect(b.pickupBeats).toBe(a.pickupBeats);
  expect(b.keySig).toBe(a.keySig);
  expect(b.notes).toEqual(a.notes);
}

describe('share codec', () => {
  it('round-trips every library song', () => {
    // Share links carry no slur flag, so printed slurs (amazing-grace) are dropped. Follow-up in the progression tracker.
    for (const s of LIBRARY) expectSame({ ...s, notes: s.notes.map(({ slur: _slur, ...n }) => n) }, decodeSong(encodeSong(s)));
  });

  it('round-trips unicode title, triplets, 6/8, negative key, fractional bpm', () => {
    const s = base({
      title: "Åsa's låt ♪", bpm: 97.5, timeSig: [6, 8], pickupBeats: 1 / 3, keySig: -3,
      notes: [
        { midi: 72, beat: 0, beats: 1 / 3 },
        { midi: 74, beat: 1 / 3, beats: 1 / 3 },
        { midi: 76, beat: 2 / 3, beats: 1 / 3 },
        { midi: 77, beat: 1, beats: 2.5 },
      ],
    });
    const d = decodeSong(encodeSong(s));
    expectSame(s, d);
    expect(d?.source).toBe('recorded');
    expect(d?.id).not.toBe(s.id);
  });

  it('encodes a 60-note song in at most 300 characters', () => {
    const notes = Array.from({ length: 60 }, (_, i) => ({ midi: 72 + (i % 7), beat: i, beats: 1 }));
    const e = encodeSong(base({ title: 'Sextio', notes }));
    expect(e.length).toBeLessThanOrEqual(300);
    expect(e).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('returns null for bad input', () => {
    const notes = Array.from({ length: 10 }, (_, i) => ({ midi: 60 + i, beat: i, beats: 1 }));
    const e = encodeSong(base({ notes }));
    expect(decodeSong('')).toBeNull();
    expect(decodeSong('!!!')).toBeNull();
    expect(decodeSong(e.slice(0, Math.floor(e.length / 2)))).toBeNull();
    const bytes = Uint8Array.from(atob(e.replace(/-/g, '+').replace(/_/g, '/') + '=='.slice(0, (4 - (e.length % 4)) % 4)), (c) => c.charCodeAt(0));
    bytes[0] = 99;
    const bad = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(decodeSong(bad)).toBeNull();
  });
  it('returns null for decodable but unplayable songs', () => {
    const n = (midi: number, beats = 1) => ({ midi, beat: 0, beats });
    for (const bad of [
      base({ bpm: 0, notes: [n(67)] }),
      base({ notes: [n(40)] }),
      base({ notes: [n(67, 0)] }),
      base({ notes: [] }),
    ]) {
      expect(decodeSong(encodeSong(bad))).toBeNull();
    }
  });
});

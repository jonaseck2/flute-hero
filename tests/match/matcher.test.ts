import { describe, it, expect } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { matchSong, matchScore, adoptLibrary, MATCH_THRESHOLD } from '../../src/match/matcher';
import type { Note } from '../../src/song/types';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shift = (notes: Note[], d: number): Note[] => notes.map((n) => ({ ...n, midi: n.midi + d }));

describe('matchSong', () => {
  for (const song of LIBRARY) {
    describe(song.id, () => {
      it.each([2, -3])('matches transposed by %i', (d) => {
        const m = matchSong(shift(song.notes, d), LIBRARY);
        expect(m?.libraryId).toBe(song.id);
        expect(m?.transpose).toBe(d);
      });

      it('matches the first 12 notes starting at note 4', () => {
        const m = matchSong(song.notes.slice(4, 16), LIBRARY);
        expect(m?.libraryId).toBe(song.id);
      });

      it('matches with one wrong note in 16', () => {
        const q = song.notes.slice(0, 16).map((n) => ({ ...n }));
        const rand = mulberry32(song.id.length * 7919);
        const k = 2 + Math.floor(rand() * 12);
        q[k] = { ...q[k]!, midi: q[k]!.midi + (rand() < 0.5 ? 1 : -2) };
        const m = matchSong(q, LIBRARY);
        expect(m?.libraryId).toBe(song.id);
      });
    });
  }

  it('returns null for 50 seeded random melodies', () => {
    const rand = mulberry32(12345);
    for (let r = 0; r < 50; r++) {
      const notes: Note[] = [];
      for (let i = 0; i < 16; i++) {
        notes.push({ midi: 60 + Math.floor(rand() * 18), beat: i, beats: [0.5, 1, 2][Math.floor(rand() * 3)]! });
      }
      expect(matchSong(notes, LIBRARY)).toBeNull();
    }
  });

  it('returns null for fewer than 5 notes', () => {
    expect(matchSong(LIBRARY[0]!.notes.slice(0, 4), LIBRARY)).toBeNull();
  });

  it('threshold sits strictly between 0 and 1', () => {
    expect(MATCH_THRESHOLD).toBeGreaterThan(0);
    expect(MATCH_THRESHOLD).toBeLessThan(1);
  });
});

describe('adoptLibrary', () => {
  it('copies with new id, library source, shifted notes', () => {
    const lib = LIBRARY[0]!;
    const s = adoptLibrary(lib, 3);
    expect(s.id).not.toBe(lib.id);
    expect(s.source).toBe('library');
    expect(s.libraryId).toBe(lib.id);
    expect(s.notes.map((n) => n.midi)).toEqual(lib.notes.map((n) => n.midi + 3));
    expect(lib.notes[0]!.midi).toBe(LIBRARY[0]!.notes[0]!.midi);
  });
});

describe('matchScore', () => {
  const song = LIBRARY[0]!;
  it('equals matchSong score when above the threshold', () => {
    const m = matchSong(song.notes, [song])!;
    expect(matchScore(song.notes, song)).toBeCloseTo(m.score, 12);
  });
  it('returns values below the threshold, where matchSong returns null', () => {
    const other = LIBRARY[1]!;
    const q = other.notes.slice(0, 12);
    const s = matchScore(q, song);
    expect(s).toBeLessThan(MATCH_THRESHOLD);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(matchSong(q, [song])).toBeNull();
  });
  it('is 0 for a query under two notes', () => {
    expect(matchScore(song.notes.slice(0, 1), song)).toBe(0);
  });
});

import { describe, it, expect } from 'vitest';
import { isValidSong } from '../../src/song/validate';
import { LIBRARY } from '../../src/library/songs';
import type { Song } from '../../src/song/types';

const good: Song = {
  id: 'x', title: 'T', bpm: 100, timeSig: [4, 4], pickupBeats: 0, keySig: 0,
  source: 'recorded', createdAt: 1,
  notes: [{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 1 }],
};

describe('isValidSong', () => {
  it('accepts every library song and a plain song', () => {
    expect(isValidSong(good)).toBe(true);
    for (const s of LIBRARY) expect(isValidSong(s), s.id).toBe(true);
  });
  it('accepts a slur flag and rejects a non-boolean one', () => {
    expect(isValidSong({ ...good, notes: [{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 1, slur: true }] })).toBe(true);
    expect(isValidSong({ ...good, notes: [{ midi: 67, beat: 0, beats: 1, slur: 'yes' }] })).toBe(false);
  });
  const bad: [string, unknown][] = [
    ['null', null],
    ['bpm 0', { ...good, bpm: 0 }],
    ['bpm 301', { ...good, bpm: 301 }],
    ['bpm NaN', { ...good, bpm: NaN }],
    ['midi 40', { ...good, notes: [{ midi: 40, beat: 0, beats: 1 }] }],
    ['midi 87', { ...good, notes: [{ midi: 87, beat: 0, beats: 1 }] }],
    ['midi 60.5', { ...good, notes: [{ midi: 60.5, beat: 0, beats: 1 }] }],
    ['beats 0', { ...good, notes: [{ midi: 67, beat: 0, beats: 0 }] }],
    ['negative beat', { ...good, notes: [{ midi: 67, beat: -1, beats: 1 }] }],
    ['decreasing beat', { ...good, notes: [{ midi: 67, beat: 2, beats: 1 }, { midi: 67, beat: 1, beats: 1 }] }],
    ['no notes', { ...good, notes: [] }],
    ['null note', { ...good, notes: [null] }],
    ['timeSig 5/4', { ...good, timeSig: [5, 4] }],
    ['keySig 8', { ...good, keySig: 8 }],
    ['keySig 1.5', { ...good, keySig: 1.5 }],
    ['origin unknown', { ...good, origin: 'tape' }],
    ['origin number', { ...good, origin: 1 }],
    ['tags not a list', { ...good, tags: 'march' }],
    ['tags with a number', { ...good, tags: ['march', 1] }],
  ];
  it('accepts tags as a list of strings', () => expect(isValidSong({ ...good, tags: ['march'] })).toBe(true));
  it('accepts a song without origin (old songs) and every listed origin', () => {
    expect('origin' in good).toBe(false);
    expect(isValidSong(good)).toBe(true);
    for (const origin of ['mic', 'editor', 'midi', 'musicxml']) expect(isValidSong({ ...good, origin }), origin).toBe(true);
  });
  for (const [name, v] of bad) it(`rejects ${name}`, () => expect(isValidSong(v)).toBe(false));
});

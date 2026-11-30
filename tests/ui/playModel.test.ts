import { describe, it, expect } from 'vitest';
import { loopSong, LoopCounter, levelLook, localIsoDate } from '../../src/ui/playModel';
import type { Song } from '../../src/song/types';

const song: Song = {
  id: 's', title: 't', bpm: 100, timeSig: [4, 4], pickupBeats: 1, keySig: 0, source: 'library', createdAt: 0,
  notes: [0, 1, 3, 5, 9, 13].map((beat, i) => ({ midi: 60 + i, beat, beats: 1 })),
};

describe('loopSong', () => {
  it('keeps the notes in the range and shifts them by whole bars', () => {
    const s = loopSong(song, { fromBeat: 5, toBeat: 13 })!;
    expect(s.notes.map((n) => n.midi)).toEqual([63, 64]);
    expect(s.notes.map((n) => n.beat)).toEqual([1, 5]);
    expect(s.id).toBe('s');
  });
  it('returns null for a range without notes', () => {
    expect(loopSong(song, { fromBeat: 20, toBeat: 30 })).toBeNull();
  });
});

describe('LoopCounter', () => {
  it('is done after two clean passes in a row', () => {
    const c = new LoopCounter();
    expect(c.pass(true)).toBe('again');
    expect(c.pass(false)).toBe('again');
    expect(c.pass(true)).toBe('again');
    expect(c.pass(true)).toBe('done');
  });
});

describe('levelLook', () => {
  it('follows the level emphasis', () => {
    expect(levelLook('easy', true)).toEqual({ staff: 0.3, blocks: 'solid' });
    expect(levelLook('medium', true)).toEqual({ staff: 0.7, blocks: 'dim' });
    expect(levelLook('hard', true)).toEqual({ staff: 1, blocks: 'outline' });
  });
  it('hides the staff below Hard and the blocks on Hard', () => {
    expect(levelLook('easy', false)).toEqual({ staff: 0, blocks: 'solid' });
    expect(levelLook('medium', false)).toEqual({ staff: 0, blocks: 'dim' });
    expect(levelLook('hard', false)).toEqual({ staff: 1, blocks: 'none' });
  });
});

describe('localIsoDate', () => {
  it('uses the local calendar date', () => {
    expect(localIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { createStore } from '../../src/storage/store';
import { phraseIndex, phrasePlan, recordPhrasePass, splitPhrases, type Phrase } from '../../src/game/phrases';
import type { Song } from '../../src/song/types';

const EPS = 1e-6;
const barsOf = (s: Song, p: Phrase, first: boolean): number => {
  const q = (s.timeSig[0] * 4) / s.timeSig[1];
  return (p.toBeat - p.fromBeat - (first ? s.pickupBeats : 0)) / q;
};

/** A song of `bars` bars of 4/4 quarter notes: no rests, no note of 2 beats or more. */
const steady = (bars: number, pickup = 0): Song => ({
  id: 'steady', title: 'steady', bpm: 100, timeSig: [4, 4], pickupBeats: pickup, keySig: 0, source: 'recorded', createdAt: 0,
  notes: Array.from({ length: bars * 4 }, (_, i) => ({ midi: 67 + (i % 3), beat: pickup + i, beats: 1 })),
});

describe('splitPhrases on the library', () => {
  for (const song of LIBRARY) {
    it(`${song.id}: contiguous, covers each note once, 2-4 bars, deterministic`, () => {
      const ph = splitPhrases(song);
      expect(ph.length).toBeGreaterThan(0);
      expect(ph[0]!.fromBeat).toBe(0);
      for (let i = 1; i < ph.length; i++) expect(ph[i]!.fromBeat).toBeCloseTo(ph[i - 1]!.toBeat, 9);
      const count = song.notes.map((n) => ph.filter((p) => n.beat >= p.fromBeat - EPS && n.beat < p.toBeat - EPS).length);
      expect(count.every((c) => c === 1), song.id).toBe(true);
      ph.forEach((p, i) => {
        const b = barsOf(song, p, i === 0);
        if (ph.length > 1) expect(b, `${song.id} phrase ${i}`).toBeGreaterThanOrEqual(2 - EPS);
        expect(b, `${song.id} phrase ${i}`).toBeLessThanOrEqual(4 + EPS);
        expect(Number.isInteger(Math.round(b * 1e6) / 1e6)).toBe(true);
      });
      expect(splitPhrases(song)).toEqual(ph);
    });
  }
});

describe('splitPhrases rules', () => {
  it('splits a song with no rests every 4 bars', () => {
    expect(splitPhrases(steady(12))).toEqual([
      { fromBeat: 0, toBeat: 16 }, { fromBeat: 16, toBeat: 32 }, { fromBeat: 32, toBeat: 48 },
    ]);
  });
  it('puts the pickup in phrase 1', () => {
    const p = splitPhrases(steady(8, 1));
    expect(p[0]).toEqual({ fromBeat: 0, toBeat: 17 });
    expect(p[1]).toEqual({ fromBeat: 17, toBeat: 33 });
  });
  it('closes at a bar line after a long note, from bar 2 on', () => {
    const s = steady(8);
    // Bar 1 ends in a half note (ignored: a phrase has 2 bars at least), bar 3 ends in a half note.
    s.notes = s.notes.filter((n) => n.beat < 2 || n.beat >= 4).filter((n) => n.beat < 10 || n.beat >= 12);
    s.notes.push({ midi: 67, beat: 2, beats: 2 }, { midi: 67, beat: 10, beats: 2 });
    s.notes.sort((a, b) => a.beat - b.beat);
    expect(splitPhrases(s)[0]).toEqual({ fromBeat: 0, toBeat: 12 });
  });
  it('closes after a rest of 1 beat or more', () => {
    const s = steady(8);
    s.notes = s.notes.filter((n) => n.beat !== 7); // bar 2 ends in a 1-beat rest
    expect(splitPhrases(s)[0]).toEqual({ fromBeat: 0, toBeat: 8 });
  });
  it('joins a 1-bar tail to the previous phrase, and shares 5 bars as 3 + 2 after a 4-bar phrase', () => {
    expect(splitPhrases(steady(5))).toEqual([{ fromBeat: 0, toBeat: 12 }, { fromBeat: 12, toBeat: 20 }]);
    expect(splitPhrases(steady(9))).toEqual([
      { fromBeat: 0, toBeat: 16 }, { fromBeat: 16, toBeat: 28 }, { fromBeat: 28, toBeat: 36 },
    ]);
    const s = steady(7); // 4 + 3 stays
    expect(splitPhrases(s)).toEqual([{ fromBeat: 0, toBeat: 16 }, { fromBeat: 16, toBeat: 28 }]);
  });
  it('gives one phrase for a 1-bar song and none for an empty one', () => {
    expect(splitPhrases(steady(1))).toEqual([{ fromBeat: 0, toBeat: 4 }]);
    expect(splitPhrases({ ...steady(1), notes: [] })).toEqual([]);
  });
});

describe('phrasePlan', () => {
  const ph = (n: number): Phrase[] => Array.from({ length: n }, (_, i) => ({ fromBeat: i * 8, toBeat: i * 8 + 8 }));
  it('runs A, B, A+B, C, D, C+D, E and then the whole song for 5 phrases', () => {
    expect(phrasePlan(ph(5)).map((p) => [p.fromBeat / 8, p.toBeat / 8])).toEqual([
      [0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [2, 4], [4, 5], [0, 5],
    ]);
  });
  it('does not repeat the whole song as a last step', () => {
    expect(phrasePlan(ph(2)).length).toBe(3);
    expect(phrasePlan(ph(1))).toEqual(ph(1));
    expect(phrasePlan([])).toEqual([]);
  });
});

describe('recordPhrasePass', () => {
  const song = steady(12);
  const [a, b] = splitPhrases(song);
  it('marks a phrase learned after 2 clean passes in a row, across visits', () => {
    const store = createStore(null);
    expect(recordPhrasePass(store, song, a!, true)).toBe(false);
    expect(store.getPhraseStreak(song.id, 0)).toBe(1);
    expect(recordPhrasePass(store, song, a!, true)).toBe(true);
    expect(store.getPhraseProgress(song.id)).toEqual([true]);
    expect(phraseIndex(splitPhrases(song), b!)).toBe(1);
  });
  it('resets the streak on a pass with a miss', () => {
    const store = createStore(null);
    recordPhrasePass(store, song, b!, true);
    recordPhrasePass(store, song, b!, false);
    expect(recordPhrasePass(store, song, b!, true)).toBe(false);
    expect(store.getPhraseProgress(song.id)).toEqual([]);
  });
  it('ignores a range that is not one phrase, and never un-learns', () => {
    const store = createStore(null);
    const pair = { fromBeat: a!.fromBeat, toBeat: b!.toBeat };
    expect(recordPhrasePass(store, song, pair, true)).toBe(false);
    expect(store.getPhraseStreak(song.id, 0)).toBe(0);
    recordPhrasePass(store, song, a!, true);
    recordPhrasePass(store, song, a!, true);
    recordPhrasePass(store, song, a!, false);
    expect(store.getPhraseProgress(song.id)[0]).toBe(true);
  });
});

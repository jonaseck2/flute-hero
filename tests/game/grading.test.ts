import { describe, it, expect } from 'vitest';
import type { Song, TimeSig } from '../../src/song/types';
import { Combo, POINTS, gradeTiming, hardestBars, masteryOf, type Grade } from '../../src/game/grading';

const song = (bars: number, ts: TimeSig = [4, 4], pickup = 0): Song => {
  const q = (ts[0] * 4) / ts[1];
  const notes = [];
  for (let b = 0; b < bars; b++) for (let k = 0; k < q; k++) notes.push({ midi: 60, beat: pickup + b * q + k, beats: 1 });
  return { id: 's', title: 't', bpm: 60, timeSig: ts, pickupBeats: pickup, keySig: 0, source: 'recorded', createdAt: 0, notes };
};

describe('gradeTiming', () => {
  it('Easy bands (perfect 150)', () => {
    expect(gradeTiming(150, 150)).toBe('perfect');
    expect(gradeTiming(151, 150)).toBe('great');
    expect(gradeTiming(200, 150)).toBe('great');
    expect(gradeTiming(201, 150)).toBe('good');
    expect(gradeTiming(250, 150)).toBe('good');
    expect(gradeTiming(300, 150)).toBe('close');
    expect(gradeTiming(400, 150)).toBe('close');
    expect(gradeTiming(401, 150)).toBeNull();
  });
  it('Hard bands (perfect 60)', () => {
    expect(gradeTiming(60, 60)).toBe('perfect');
    expect(gradeTiming(61, 60)).toBe('great');
    expect(gradeTiming(120, 60)).toBe('great');
    expect(gradeTiming(121, 60)).toBe('good');
  });
  it('points', () => expect(POINTS).toEqual({ perfect: 100, great: 70, good: 40, close: 10 }));
});

describe('Combo', () => {
  it('8 perfects -> x2, 32 -> x4 cap, miss -> x3', () => {
    const c = new Combo();
    expect(c.multiplier).toBe(1);
    for (let i = 0; i < 7; i++) c.hit('perfect');
    expect(c.multiplier).toBe(1);
    c.hit('good');
    expect(c.multiplier).toBe(2);
    for (let i = 0; i < 24; i++) c.hit('perfect');
    expect(c.multiplier).toBe(4);
    expect(c.best).toBe(32);
    c.miss();
    expect(c.multiplier).toBe(3);
  });
  it('miss never goes below x1', () => {
    const c = new Combo();
    c.miss();
    expect(c.multiplier).toBe(1);
  });
  it('close holds the multiplier and the run counter', () => {
    const c = new Combo();
    for (let i = 0; i < 7; i++) c.hit('perfect');
    c.hit('close');
    expect(c.multiplier).toBe(1);
    c.hit('perfect');
    expect(c.multiplier).toBe(2);
    c.hit('close');
    expect(c.multiplier).toBe(2);
  });
});

describe('masteryOf', () => {
  it('weights', () => {
    expect(masteryOf(['perfect', 'perfect'])).toBe(1);
    expect(masteryOf(['good', 'good'])).toBeCloseTo(0.7);
    expect(masteryOf(['perfect', null])).toBeCloseTo(0.5);
    expect(masteryOf(['great', 'close'])).toBeCloseTo(0.425);
    expect(masteryOf([])).toBe(0);
  });
});

describe('hardestBars', () => {
  it('a song with fewer than 4 bars gives the whole song', () => {
    const s = song(2);
    expect(hardestBars(s, s.notes.map(() => 'perfect' as Grade))).toEqual({ fromBeat: 0, toBeat: 8 });
  });
  it('12 bars, misses in bars 5-8 -> beats 16..32', () => {
    const s = song(12);
    const g: (Grade | null)[] = s.notes.map((_, i) => (i >= 16 && i < 32 ? null : 'perfect'));
    expect(hardestBars(s, g)).toEqual({ fromBeat: 16, toBeat: 32 });
  });
  it('bar length follows the time signature and pickup', () => {
    const s = song(8, [3, 4], 1); // bars of 3 beats starting at beat 1
    const g: (Grade | null)[] = s.notes.map((_, i) => (i >= 12 && i < 24 ? 'close' : 'perfect'));
    expect(hardestBars(s, g)).toEqual({ fromBeat: 13, toBeat: 25 });
  });
  it('6/8 bars are 3 quarter beats', () => {
    const s = song(8, [6, 8]);
    const g: (Grade | null)[] = s.notes.map((_, i) => (i >= 12 && i < 24 ? null : 'good'));
    expect(hardestBars(s, g)).toEqual({ fromBeat: 12, toBeat: 24 });
  });
});

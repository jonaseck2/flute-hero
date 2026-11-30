import { describe, it, expect } from 'vitest';
import { staffY, ledgerLines, barBeats, headKind, visibleRange } from '../../src/ui/staffLayout';
import type { Song } from '../../src/song/types';

const song = (timeSig: Song['timeSig'], pickupBeats: number, end: number): Song => ({
  id: 's', title: 't', bpm: 100, timeSig, pickupBeats, keySig: 0, source: 'library', createdAt: 0,
  notes: [{ midi: 60, beat: 0, beats: end }],
});

describe('staffY', () => {
  it('maps pitches to steps (0 = E4 bottom line)', () => {
    expect(staffY(64, 0).step).toBe(0);
    expect(staffY(71, 0).step).toBe(4);
    expect(staffY(60, 0).step).toBe(-2);
    expect(staffY(86, 0).step).toBe(13); // D6
    expect(staffY(81, 0).step).toBe(10); // A5
  });
  it('gives ledger lines outside the staff', () => {
    expect(ledgerLines(-2)).toEqual([-2]);
    expect(ledgerLines(10)).toEqual([10]);
    expect(ledgerLines(13)).toEqual([10, 12]);
    expect(ledgerLines(-3)).toEqual([-2]);
    expect(ledgerLines(4)).toEqual([]);
  });
  it('marks accidentals only outside the key', () => {
    expect(staffY(66, 1).accidental).toBeNull();
    expect(staffY(66, 0).accidental).toBe('♯');
    expect(staffY(70, -1).accidental).toBeNull();
    expect(staffY(71, -1).accidental).toBe('♮');
    expect(staffY(65, 1).accidental).toBe('♮');
    expect(staffY(70, -1).step).toBe(4); // B♭4 sits on B
  });
});

describe('barBeats', () => {
  it('honours the pickup in 3/4', () => {
    expect(barBeats(song([3, 4], 1, 10)).slice(0, 3)).toEqual([1, 4, 7]);
  });
  it('uses 4/4 bars of 4 beats', () => {
    expect(barBeats(song([4, 4], 0, 9)).slice(0, 3)).toEqual([0, 4, 8]);
  });
});

describe('headKind', () => {
  it('opens at 2 beats and above', () => {
    expect(headKind(1.5)).toBe('filled');
    expect(headKind(2)).toBe('open');
  });
});

describe('barBeats other meters', () => {
  it('6/8 bars are 3 quarter beats', () => {
    expect(barBeats(song([6, 8], 0, 10)).slice(0, 4)).toEqual([0, 3, 6, 9]);
  });
  it('2/4 bars are 2 beats', () => {
    expect(barBeats(song([2, 4], 0, 7)).slice(0, 4)).toEqual([0, 2, 4, 6]);
  });
});

describe('visibleRange', () => {
  const beats = [0, 1, 1, 2, 4, 8];
  it('returns the half-open index range inside [from, to]', () => {
    expect(visibleRange(beats, 1, 4)).toEqual([1, 5]);
    expect(visibleRange(beats, 1.5, 3)).toEqual([3, 4]);
  });
  it('handles empty and out-of-range windows', () => {
    expect(visibleRange(beats, 9, 20)).toEqual([6, 6]);
    expect(visibleRange(beats, -5, -1)).toEqual([0, 0]);
    expect(visibleRange([], 0, 5)).toEqual([0, 0]);
    expect(visibleRange(beats, -5, 100)).toEqual([0, 6]);
  });
});

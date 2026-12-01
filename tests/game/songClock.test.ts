import { describe, expect, it } from 'vitest';
import { SongClock } from '../../src/game/songClock';
import type { Song } from '../../src/song/types';

// 60 quarter notes at 60 bpm, alternating C5 / D5 so every note has a distinct pitch from its neighbours.
const song: Song = {
  id: 't', title: 't', bpm: 60, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'library', createdAt: 0,
  notes: Array.from({ length: 60 }, (_, i) => ({ midi: 72 + (i % 2) * 2, beat: i, beats: 1 })),
};

/** A player at `factor` x the song's bpm, `jit(i)` seconds off each note. */
function play(clock: SongClock, factor: number, jit: (i: number) => number = () => 0, n = 40): void {
  for (let i = 0; i < n; i++) clock.onOnset(song.notes[i]!.midi, i / factor + jit(i));
}

describe('SongClock', () => {
  it('a constant early player raises the rate toward the player', () => {
    const c = new SongClock(song, 0.7, 0.7, true);
    play(c, 1.3);
    expect(c.rate()).toBeGreaterThan(1.2);
    expect(c.rate()).toBeLessThan(1.4);
  });
  it('a constant slow player lowers the rate', () => {
    const c = new SongClock(song, 1, 1, true);
    play(c, 0.8);
    expect(c.rate()).toBeLessThan(0.9);
    expect(c.rate()).toBeGreaterThanOrEqual(0.5);
  });
  it('a jittered on-tempo player keeps the rate within 3 %', () => {
    const c = new SongClock(song, 1, 1, true);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    let lo = 1, hi = 1;
    for (let i = 0; i < 40; i++) {
      c.onOnset(song.notes[i]!.midi, i + rnd() * 0.025);
      lo = Math.min(lo, c.rate()); hi = Math.max(hi, c.rate());
    }
    expect(lo).toBeGreaterThan(0.97);
    expect(hi).toBeLessThan(1.03);
  });
  it('a step is capped at 8 % and the rate stays within 0.5-1.5', () => {
    const c = new SongClock(song, 1, 1, true);
    c.onJudged(5, 0, 1); // 5 beats early in one note: uncapped step would be +175 %
    expect(c.rate()).toBeCloseTo(1.08, 6);
    for (let i = 0; i < 50; i++) c.onJudged(5, 0, 1);
    expect(c.rate()).toBe(1.5);
    for (let i = 0; i < 100; i++) c.onJudged(0, 5, 1);
    expect(c.rate()).toBe(0.5);
  });
  it('wrong notes and missed notes never move the rate', () => {
    const c = new SongClock(song, 1, 1, true);
    c.onOnset(60, 0.5); // pitch not in the song
    c.tick(500); // every note missed
    expect(c.rate()).toBe(1);
  });
  it('follow off: the rate stays at the start factor', () => {
    const c = new SongClock(song, 0.7, 0.7, false);
    play(c, 1.3);
    expect(c.rate()).toBe(0.7);
    expect(c.songTime(2)).toBeCloseTo(2, 9);
  });
});

import { runTempo } from '../../src/game/followConfig';
describe('runTempo', () => {
  it('a followed run counts at its average tempo, any other run at the nominal one', () => {
    expect(runTempo(0.7, true, 9.1, 10)).toBeCloseTo(0.91);
    expect(runTempo(0.7, false, 9.1, 10)).toBe(0.7);
    expect(runTempo(0.7, true, 0, 0)).toBe(0.7);
  });
});

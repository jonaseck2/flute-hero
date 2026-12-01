import { describe, it, expect } from 'vitest';
import { barPattern, drumHits, renderVoices, mixHits, bandFraction, type DrumVoice } from '../../src/audio/drums';
import { DRUM_GAIN, ROLL_DB, ROLL_STROKES, FLAM_MS } from '../../src/audio/drumConfig';
import type { Song, TimeSig } from '../../src/song/types';

const SR = 44100;
const flat = (sig: TimeSig, tier: 1 | 2 | 3 | 4, ps: boolean) =>
  barPattern(sig, tier, ps).filter((h) => !h.delay).map((h) => `${h.beat}${h.voice[0]}`).sort().join(' ');
const sorted = (s: string) => s.split(' ').sort().join(' ');

describe('barPattern', () => {
  // [sig, tier 2 pattern] A = accent, t = tap. Eighths 0.5 beats apart, accents on the strong beats.
  const tier2: [TimeSig, string][] = [
    [[2, 4], '0a 0.5t 1a 1.5t'],
    [[3, 4], '0a 0.5t 1t 1.5t 2t 2.5t'],
    [[4, 4], '0a 0.5t 1t 1.5t 2a 2.5t 3t 3.5t'],
    [[6, 8], '0a 0.5t 1t 1.5a 2t 2.5t'],
  ];
  it.each(tier2)('tier 2 in %j is right-left eighths with accents', (sig, expected) => {
    expect(flat(sig, 2, false)).toBe(sorted(expected));
    expect(flat(sig, 2, true)).toBe(sorted(expected)); // phrase flag changes nothing below tier 3
  });
  it.each(tier2)('tier 1 in %j is one tap on beat 1', (sig) => {
    const p = barPattern(sig, 1, true);
    expect(p).toEqual([{ beat: 0, voice: 'tap', gain: DRUM_GAIN.tap }]);
  });
  it('tier 3 adds a roll only in the last beat before a phrase start', () => {
    for (const [sig] of tier2) {
      const len = sig[0] * (sig[1] === 8 ? 0.5 : 1);
      expect(barPattern(sig, 3, false).filter((h) => h.voice === 'roll')).toEqual([]);
      const roll = barPattern(sig, 3, true).filter((h) => h.voice === 'roll');
      expect(roll.length).toBe(ROLL_STROKES);
      for (const h of roll) {
        expect(h.beat).toBeGreaterThanOrEqual(len - 1);
        expect(h.beat).toBeLessThan(len);
        expect(h.gain).toBeCloseTo(DRUM_GAIN.tap * 10 ** (ROLL_DB / 20), 6);
      }
      // the roll replaces the eighth taps in that beat
      expect(barPattern(sig, 3, true).filter((h) => h.voice === 'tap' && h.beat >= len - 1)).toEqual([]);
    }
  });
  it('tier 4 adds a flam and a bass on each strong beat', () => {
    const p = barPattern([4, 4], 4, false);
    const bass = p.filter((h) => h.voice === 'bass').map((h) => h.beat);
    expect(bass).toEqual([0, 2]);
    const flams = p.filter((h) => h.voice === 'accent' && h.delay);
    expect(flams.map((h) => h.beat)).toEqual([0, 2]);
    expect(flams.every((h) => h.delay === FLAM_MS / 1000)).toBe(true);
    expect(flat([4, 4], 4, false)).toBe(sorted('0a 0b 0.5t 1t 1.5t 2a 2b 2.5t 3t 3.5t'));
    expect(barPattern([6, 8], 4, false).filter((h) => h.voice === 'bass').map((h) => h.beat)).toEqual([0, 1.5]);
    expect(barPattern([3, 4], 4, false).filter((h) => h.voice === 'bass').map((h) => h.beat)).toEqual([0]);
  });
});

const song = (timeSig: TimeSig, bpm: number, bars: number, pickupBeats = 0): Song => {
  const len = timeSig[0] * (timeSig[1] === 8 ? 0.5 : 1);
  return {
    id: 's', title: 's', bpm, timeSig, pickupBeats, keySig: 0, source: 'library', createdAt: 0,
    notes: [{ midi: 72, beat: pickupBeats + bars * len - 1, beats: 1 }],
  };
};

describe('drumHits', () => {
  it('6/8 at 168 puts eighths 0.5 beats apart in time', () => {
    const hits = drumHits(song([6, 8], 168, 2), 1, () => 2);
    const spb = 60 / 168;
    const times = hits.filter((h) => h.t < 3 * spb - 1e-9).map((h) => h.t);
    expect(times.length).toBe(6);
    for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeCloseTo(0.5 * spb, 9);
  });
  it('starts at the pickup and follows the tempo factor', () => {
    const hits = drumHits(song([2, 4], 120, 2, 1), 0.5, () => 1);
    expect(hits.map((h) => h.t)).toEqual([1, 3]); // bar 0 at beat 1, bar 1 at beat 3, 60 bpm
    expect(hits.every((h) => h.voice === 'tap')).toBe(true);
  });
  it('asks the tier per bar and rolls before every fourth bar', () => {
    const asked: number[] = [];
    const hits = drumHits(song([4, 4], 100, 8), 1, (b) => { asked.push(b); return 3; });
    expect(asked).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const rollBars = new Set(hits.filter((h) => h.voice === 'roll').map((h) => Math.floor(h.t / (4 * 0.6) + 1e-9)));
    expect([...rollBars].sort()).toEqual([3, 7]);
  });
  it('a miss steps the tier down for that bar only', () => {
    const hits = drumHits(song([2, 4], 120, 3), 1, (b) => (b === 1 ? 1 : 2));
    const bar = (b: number) => hits.filter((h) => h.t >= b && h.t < b + 1 - 1e-9).length;
    expect([bar(0), bar(1), bar(2)]).toEqual([4, 1, 4]);
  });
  it('is sorted by time', () => {
    const hits = drumHits(song([4, 4], 100, 4), 1, () => 4);
    for (let i = 1; i < hits.length; i++) expect(hits[i]!.t).toBeGreaterThanOrEqual(hits[i - 1]!.t);
  });
});

describe('voices', () => {
  const voices = renderVoices(SR);
  const names = Object.keys(voices) as DrumVoice[];
  it('are deterministic', () => {
    const b = renderVoices(SR);
    for (const n of names) expect(Array.from(b[n])).toEqual(Array.from(voices[n]));
  });
  it('are normalised, finite and non-silent', () => {
    for (const n of names) {
      let peak = 0;
      for (const v of voices[n]) { expect(Number.isFinite(v)).toBe(true); peak = Math.max(peak, Math.abs(v)); }
      expect(peak).toBeCloseTo(1, 5);
    }
  });
  // Measured bandFraction (400-2600 Hz), 2026-12-01. 44100 Hz: accent 0.00067, tap 0.00053, roll 0.00105, rim 0.00004,
  // bass 0.00004. 16000 Hz: accent 0.00066, tap 0.00055, roll 0.00101, rim 0.00010, bass 0.00004. Bar: 0.10.
  it.each(['tap', 'accent', 'roll', 'rim', 'bass'] as DrumVoice[])('%s keeps at most 10 percent of its energy in 400-2600 Hz', (n) => {
    expect(bandFraction(voices[n], SR)).toBeLessThanOrEqual(0.1);
    expect(bandFraction(voices[n], SR)).toBeLessThan(0.01); // 10x margin over the measured maximum: a voice that loses its filter fails here
  });
  it('also at 16000 Hz', () => {
    const v16 = renderVoices(16000);
    for (const n of names) expect(bandFraction(v16[n], 16000)).toBeLessThanOrEqual(0.1);
  });
  it('bandFraction measures a 1 kHz sine as in band and a 100 Hz sine as out', () => {
    const sine = (f: number) => Float32Array.from({ length: 8192 }, (_, i) => Math.sin((2 * Math.PI * f * i) / SR));
    expect(bandFraction(sine(1000), SR)).toBeGreaterThan(0.95);
    expect(bandFraction(sine(100), SR)).toBeLessThan(0.05);
  });
});

describe('mixHits', () => {
  it('places each voice at its time, scaled by gain, and stays inside the buffer', () => {
    const voices = renderVoices(SR);
    const out = mixHits([{ t: 0.1, voice: 'tap', gain: 0.5 }, { t: 0.99, voice: 'bass', gain: 1 }], voices, SR, SR);
    expect(out.length).toBe(SR);
    const at = Math.round(0.1 * SR);
    expect(out.slice(0, at).every((v) => v === 0)).toBe(true);
    for (let i = 0; i < 50; i++) expect(out[at + i]).toBeCloseTo(voices.tap[i]! * 0.5, 6);
  });
  it('sums overlapping hits', () => {
    const voices = renderVoices(SR);
    const one = mixHits([{ t: 0, voice: 'rim', gain: 1 }], voices, SR, 4000);
    const two = mixHits([{ t: 0, voice: 'rim', gain: 1 }, { t: 0, voice: 'rim', gain: 1 }], voices, SR, 4000);
    for (let i = 0; i < 100; i++) expect(two[i]).toBeCloseTo(one[i]! * 2, 6);
  });
});

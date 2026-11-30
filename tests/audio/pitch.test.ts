import { describe, expect, it } from 'vitest';
import { freqToWritten, levelDb, rmsDb, SILENCE_DB } from '../../src/audio/pitch';
import { tone } from '../helpers/tone';

describe('freqToWritten', () => {
  it('maps sounding C5 to written C4', () => {
    const r = freqToWritten(523.25);
    expect(r.midi).toBe(60);
    expect(Math.abs(r.cents)).toBeLessThan(1);
  });
  it('maps 1046.5 Hz to written 72', () => {
    expect(freqToWritten(1046.5).midi).toBe(72);
  });
  it('reports cents offset', () => {
    expect(freqToWritten(880 * 2 ** (30 / 1200)).cents).toBeCloseTo(30, 0);
  });
});

describe('rmsDb', () => {
  it('is about -3.01 dB for a full-scale sine', () => {
    expect(Math.abs(rmsDb(tone(440, { amp: 1 })) - -3.01)).toBeLessThan(0.1);
  });
  it('is -Infinity or below -200 for silence', () => {
    expect(rmsDb(new Float32Array(2048))).toBeLessThan(-200);
  });
  it('exports SILENCE_DB = -45', () => {
    expect(SILENCE_DB).toBe(-45);
  });
});

describe('levelDb', () => {
  it('reads a 10 ms tail dip at -10 dB about 10 dB lower than a uniform buffer', () => {
    const uniform = tone(440, { amp: 0.5 });
    const dipped = tone(440, { amp: 0.5 });
    for (let i = 2048 - 480; i < 2048; i++) dipped[i] = dipped[i]! * 10 ** (-10 / 20);
    const diff = levelDb(dipped, 48000) - levelDb(uniform, 48000);
    expect(Math.abs(diff - -10)).toBeLessThan(1);
  });
  it('matches rmsDb of the last windowMs of the buffer', () => {
    const b = tone(440, { amp: 0.5 });
    expect(levelDb(b, 48000, 10)).toBeCloseTo(rmsDb(b.subarray(2048 - 480)), 6);
  });
});

import { describe, expect, it } from 'vitest';
import { freqToWritten, rmsDb, SILENCE_DB } from '../../src/audio/pitch';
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

import { describe, expect, it } from 'vitest';
import { freqToWritten, levelDb, rmsDb, SILENCE_DB } from '../../src/audio/pitch';
import { analyseFrame } from '../../src/audio/analyse';
import { INSTRUMENTS } from '../../src/song/instruments';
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

describe('freqToWritten per instrument', () => {
  it('maps 261.63 Hz to written 60 on alto and tenor, 48 on soprano', () => {
    expect(freqToWritten(261.63, INSTRUMENTS.alto.writtenOffset).midi).toBe(60);
    expect(freqToWritten(261.63, INSTRUMENTS.tenor.writtenOffset).midi).toBe(60);
    expect(freqToWritten(261.63, INSTRUMENTS.soprano.writtenOffset).midi).toBe(48);
    expect(freqToWritten(261.63).midi).toBe(48);
  });
});

describe('soprano frame unchanged', () => {
  // Captured from analyseFrame before instruments existed (2026-12-01). Cents re-captured 2026-12-02
  // after YIN interpolates on the raw difference (was +0.25 / +0.22, see tests/audio/yinBias.test.ts).
  const before = [
    { t: 1.25, db: -16.279888526695963, midi: 62, cents: -0.018936330958752023, clarity: 0.9940531104803085, masked: false },
    { t: 1.25, db: -16.273700417879112, midi: 72, cents: -0.33785608690095614, clarity: 0.9942728858441114, masked: false },
  ];
  [587.33, 1046.5].forEach((f, k) => {
    it(`analyseFrame with the default instrument equals the pre-plan value at ${f} Hz`, () => {
      const buf = tone(f, { harmonics: [1, 0.3, 0.15], noise: 0.02, amp: 0.3, seed: 3 });
      expect(analyseFrame(buf, 48000, 1.25)).toEqual(before[k]);
      expect(analyseFrame(buf, 48000, 1.25, INSTRUMENTS.soprano)).toEqual(before[k]);
    });
  });
  it('analyseFrame reads 261.63 Hz as written 60 on tenor', () => {
    const buf = tone(261.63, { harmonics: [1, 0.3, 0.15], noise: 0.02, amp: 0.3, seed: 3 });
    expect(analyseFrame(buf, 48000, 0, INSTRUMENTS.tenor).midi).toBe(60);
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

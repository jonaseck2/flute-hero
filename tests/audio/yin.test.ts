import { describe, expect, it } from 'vitest';
import { yin } from '../../src/audio/yin';
import { tone, mulberry32 } from '../helpers/tone';

const midiToFreq = (m: number) => 440 * 2 ** ((m - 69) / 12);

describe('yin', () => {
  for (let midi = 72; midi <= 98; midi++) {
    it(`detects sounding MIDI ${midi} within 10 cents`, () => {
      const f = midiToFreq(midi);
      const r = yin(tone(f, { harmonics: [1, 0.3, 0.15], noise: 0.02 }), 48000);
      expect(r).not.toBeNull();
      const cents = 1200 * Math.log2(r!.freq / f);
      expect(Math.abs(cents)).toBeLessThanOrEqual(10);
    });
  }

  it('returns null for white noise at amplitude 0.1', () => {
    const buf = new Float32Array(2048);
    const rand = mulberry32(7);
    for (let i = 0; i < buf.length; i++) buf[i] = (rand() * 2 - 1) * 0.1;
    expect(yin(buf, 48000)).toBeNull();
  });

  it('returns null for silence', () => {
    expect(yin(new Float32Array(2048), 48000)).toBeNull();
  });
});

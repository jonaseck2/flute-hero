import { describe, expect, it } from 'vitest';
import { noteFreq } from '../../src/audio/synth';
import { INSTRUMENTS } from '../../src/song/instruments';

describe('noteFreq', () => {
  it('soprano: written C5 (72) sounds at C6, 1046.5 Hz', () => {
    expect(noteFreq(72, INSTRUMENTS.soprano.writtenOffset)).toBeCloseTo(1046.5, 1);
  });
  it('alto and tenor: written A4 (69) sounds at 440 Hz', () => {
    expect(noteFreq(69, INSTRUMENTS.alto.writtenOffset)).toBeCloseTo(440, 5);
    expect(noteFreq(69, INSTRUMENTS.tenor.writtenOffset)).toBeCloseTo(440, 5);
  });
});

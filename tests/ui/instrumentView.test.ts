import { describe, it, expect } from 'vitest';
import { transposedLabel } from '../../src/ui/instrumentView';

describe('transposedLabel', () => {
  it('is null without a shift', () => expect(transposedLabel(0, 'alto')).toBeNull());
  it('names octave, fifth and fourth shifts', () => {
    expect(transposedLabel(12, 'alto')).toBe('Moved up an octave for alto');
    expect(transposedLabel(-12, 'tenor')).toBe('Moved down an octave for tenor');
    expect(transposedLabel(7, 'alto')).toBe('Moved up a fifth for alto');
    expect(transposedLabel(-5, 'alto')).toBe('Moved down a fourth for alto');
  });
});

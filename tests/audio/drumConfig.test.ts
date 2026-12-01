import { describe, it, expect } from 'vitest';
import { drumsAudible } from '../../src/audio/drumConfig';

describe('drumsAudible', () => {
  it('is false at volume 0, so nothing is scheduled or masked', () => {
    expect(drumsAudible(true, 0, false)).toBe(false);
  });
  it('is false when the feature is off', () => {
    expect(drumsAudible(false, 0.1, false)).toBe(false);
  });
  it('is true with the feature on and volume above 0', () => {
    expect(drumsAudible(true, 0.1, false)).toBe(true);
  });
});

import { describe, it, expect } from 'vitest';
import { deriveKeySig } from '../../src/song/keySig';

const n = (...midis: number[]) => midis.map((midi, i) => ({ midi, beat: i, beats: 1 }));

describe('deriveKeySig', () => {
  it('returns 0 for natural notes', () => expect(deriveKeySig(n(60, 62, 64))).toBe(0));
  it('returns 1 when F-sharp is present', () => expect(deriveKeySig(n(60, 66))).toBe(1));
  it('returns -1 for B-flat without F-sharp', () => expect(deriveKeySig(n(60, 70))).toBe(-1));
  it('F-sharp wins over B-flat', () => expect(deriveKeySig(n(70, 78))).toBe(1));
  it('returns 0 for an empty list', () => expect(deriveKeySig([])).toBe(0));
});

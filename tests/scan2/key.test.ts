import { describe, expect, it } from 'vitest';
import { keyZone, voteKey } from '../../src/scan2/scan';

const s = (name: string, x: number, y = 60) => ({ name, x, y });

describe('keyZone', () => {
  it('takes a key sharp 3.5 spacings after the clef centre (dev photo d6cd45cc, strip px, spacing 12)', () => {
    const syms = [s('clefG', 56), s('accidentalSharp', 98, 62), s('timeSig4', 129), s('noteheadBlack', 177)];
    expect(keyZone(syms).key).toBe(1);
  });
  it('reads three flats spaced about one spacing apart', () => {
    const syms = [s('clefG', 40), s('accidentalFlat', 80), s('accidentalFlat', 93), s('accidentalFlat', 106), s('noteheadBlack', 160)];
    expect(keyZone(syms).key).toBe(-3);
  });
  it('leaves an accidental in front of a note out of the key', () => {
    const syms = [s('clefG', 40), s('timeSig4', 75), s('noteheadBlack', 110), s('accidentalSharp', 140), s('noteheadBlack', 155)];
    expect(keyZone(syms).key).toBe(0);
  });
});

describe('voteKey', () => {
  it('takes the key most staves read', () => expect(voteKey([1, 1, 0])).toBe(1));
  it('breaks a tie toward more accidentals (a missed sharp is likelier than an invented one)', () => expect(voteKey([0, 1])).toBe(1));
  it('no staves: C major', () => expect(voteKey([])).toBe(0));
});

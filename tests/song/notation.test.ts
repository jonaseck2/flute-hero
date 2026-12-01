import { describe, it, expect } from 'vitest';
import { parseMelody } from '../../src/song/notation';

describe('parseMelody', () => {
  it('parses notes, bars and rests', () => {
    const n = parseMelody('G4:0.5 A4:0.5 | B4:1 r:1 C5:2');
    expect(n.map((x) => x.beat)).toEqual([0, 0.5, 1, 3]);
    expect(n.map((x) => x.midi)).toEqual([67, 69, 71, 72]);
    expect(n.map((x) => x.beats)).toEqual([0.5, 0.5, 1, 2]);
  });
  it('parses triplets and accidentals', () => {
    const n = parseMelody('F#4:1/3 Bb4:1/3 C5:1/3');
    expect(n.map((x) => x.midi)).toEqual([66, 70, 72]);
    expect(n[0]!.beats).toBeCloseTo(1 / 3);
    expect(n[2]!.beat).toBeCloseTo(2 / 3);
  });
  it('reads the ~ prefix as a slur into the note', () => {
    const n = parseMelody('G4:1 ~A4:1 B4:1 ~C5:2');
    expect(n.map((x) => x.slur)).toEqual([undefined, true, undefined, true]);
    expect(n.map((x) => x.midi)).toEqual([67, 69, 71, 72]);
    expect(n.map((x) => x.beat)).toEqual([0, 1, 2, 3]);
  });
  it('throws on bad tokens', () => {
    expect(() => parseMelody('X4:1')).toThrow('bad token: X4:1');
    expect(() => parseMelody('G4')).toThrow('bad token: G4');
  });
});

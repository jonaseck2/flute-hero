import { describe, expect, it } from 'vitest';
import { ECHO_RUNGS, ECHO_TIMEOUT_S, nextRung } from '../../src/progress/echo';
import { requirements } from '../../src/progress/evidence';
import { isValidSong } from '../../src/song/validate';

describe('echo rungs', () => {
  it('has 8 rungs', () => expect(ECHO_RUNGS).toHaveLength(8));
  it('times out after 12 s', () => expect(ECHO_TIMEOUT_S).toBe(12));
  for (const [r, rung] of ECHO_RUNGS.entries()) {
    it(`rung ${r}: valid, short, in its pool, carries its nodes`, () => {
      for (let seed = 1; seed <= 30; seed++) {
        const s = rung.make(seed);
        expect(isValidSong(s)).toBe(true);
        expect(s.notes.length).toBeGreaterThanOrEqual(3);
        expect(s.notes.length).toBeLessThanOrEqual(8);
        for (const n of s.notes) expect(rung.pool, `seed ${seed}`).toContain(n.midi);
        const need = requirements(s);
        for (const id of rung.nodes) expect(need, `rung ${r} seed ${seed}`).toContain(id);
        const end = s.notes[s.notes.length - 1]!;
        expect(end.beat + end.beats).toBeLessThanOrEqual(s.timeSig[1] === 8 ? 6 : 8);
        for (const n of s.notes) expect(Math.abs(n.beat * 12 - Math.round(n.beat * 12))).toBeLessThan(1e-6);
      }
    });
    it(`rung ${r}: same seed, same item`, () => {
      expect(rung.make(7)).toEqual(rung.make(7));
    });
  }
  it('different seeds give different items', () => {
    const keys = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(ECHO_RUNGS[0]!.make(i + 1).notes)));
    expect(keys.size).toBeGreaterThan(3);
  });
});

describe('nextRung', () => {
  it('goes 1 up on ok, 1 down on a miss, clamped 0 to 7', () => {
    expect(nextRung(0, false)).toBe(0);
    expect(nextRung(0, true)).toBe(1);
    expect(nextRung(7, true)).toBe(7);
    expect(nextRung(7, false)).toBe(6);
    let r = 0;
    const seq: number[] = [];
    for (const ok of [true, true, false, true, true, true, true, true, true, true, false, false]) { r = nextRung(r, ok); seq.push(r); }
    expect(seq).toEqual([1, 2, 1, 2, 3, 4, 5, 6, 7, 7, 6, 5]);
  });
});

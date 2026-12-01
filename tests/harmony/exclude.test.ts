import { describe, expect, it } from 'vitest';
import { CENTRE_S, melodyExclude } from '../../src/harmony/exclude';
import type { Song } from '../../src/song/types';

const song = (midis: number[]): Song => ({
  id: 't', title: 't', bpm: 60, keySig: 0, timeSig: [4, 4],
  notes: midis.map((midi, i) => ({ midi, beat: i, beats: 1 })),
}) as Song;

describe('melodyExclude', () => {
  const melody = song([72, 74, 76]);
  const own = song([69, 71, 72]);
  it('expect is the part-2 note at the player time t - CENTRE_S - latency, as the scoring uses', () => {
    // Stored latency 0.3 s: at t = 1.1 + C + 0.3 the player is at beat 1.1 (71), not at beat 1.4.
    expect(melodyExclude(melody, own, 1.1 + CENTRE_S + 0.3, 0, 1, 0.3)?.expect).toBe(71);
    expect(melodyExclude(melody, own, 1.85 + CENTRE_S + 0.3, 0, 1, 0.3)?.expect).toBe(71);
  });
  it('excludes every melody pitch in [t - C - L - 0.25 s, t - C]: a late previous note is excluded with a zero latency', () => {
    // At beat 1.05 with latency 0 the speaker can still be on 72 (true delay up to 250 ms).
    expect(melodyExclude(melody, own, 1.05 + CENTRE_S, 0, 1, 0)?.midi).toEqual([72, 74]);
    expect(melodyExclude(melody, own, 1.5 + CENTRE_S, 0, 1, 0)?.midi).toEqual([74]);
    expect(melodyExclude(melody, own, 1.5 + CENTRE_S, 0, 1, 0.6)?.midi).toEqual([72, 74]);
  });
  it('nothing before the first note', () => {
    expect(melodyExclude(melody, own, -1, 0, 1, 0)).toBeUndefined();
  });
});

import { describe, expect, it } from 'vitest';
import { isCollision } from '../../src/duet/collision';
import { DuetJudge, type PartNote } from '../../src/duet/judge';

const SR = 48000;
const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);

function tones(midis: number[], seconds: number, amp = 0.2): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  for (const m of midis) for (let i = 0; i < out.length; i++) out[i] = out[i]! + amp * Math.sin((2 * Math.PI * hz(m) * i) / SR);
  return out;
}

/** Runs the judge over a 2 s signal where the expected notes start at 0.5 s. */
function judge(audio: Float32Array, notes: Omit<PartNote, 't' | 'dur'>[]) {
  const j = new DuetJudge(notes.map((n) => ({ ...n, t: 0.5, dur: 1 })), SR);
  const out = [];
  for (let end = 4096; end <= audio.length; end += 800) out.push(...j.push(audio.subarray(end - 4096, end), end / SR));
  return out;
}

describe('isCollision', () => {
  it('flags unison, octave, twelfth and two octaves', () => {
    for (const iv of [0, 12, 19, 24]) expect(isCollision(70, 70 + iv)).toBe(true);
  });
  it('does not flag a fifth', () => expect(isCollision(74, 81)).toBe(false));
  it('flags a second below 400 Hz and not above 400 Hz', () => {
    expect(isCollision(66, 68)).toBe(true); // 370 Hz
    expect(isCollision(74, 76)).toBe(false); // 587 Hz
  });
});

describe('DuetJudge', () => {
  const two = [{ part: 0, index: 0, sounding: 74 }, { part: 1, index: 0, sounding: 79 }];
  it('a two-tone buffer gives hit for both notes', () => {
    const v = judge(tones([74, 79], 2), two);
    expect(v.map((x) => x.verdict)).toEqual(['hit', 'hit']);
    expect(v.every((x) => x.byRule === null && x.onsetT !== null)).toBe(true);
  });
  it('a buffer without one expected note gives wrong for it', () => {
    const v = judge(tones([74], 2), two);
    expect(v.find((x) => x.part === 0)!.verdict).toBe('hit');
    expect(v.find((x) => x.part === 1)!.verdict).toBe('wrong');
  });
  it('silence gives missed', () => {
    expect(judge(new Float32Array(2 * SR), two).map((x) => x.verdict)).toEqual(['missed', 'missed']);
  });
  it('a unison pair gives hit by collision when one player is silent', () => {
    const v = judge(tones([74], 2), [{ part: 0, index: 0, sounding: 74 }, { part: 1, index: 0, sounding: 74 }]);
    expect(v.map((x) => [x.verdict, x.byRule])).toEqual([['hit', 'collision'], ['hit', 'collision']]);
  });
  it('a collision note whose voice is absent is hit by collision, not wrong', () => {
    // part 1 expects the octave above 74; only 74 sounds, whose 2nd harmonic is absent here but sound is present
    const v = judge(tones([74], 2), [{ part: 0, index: 0, sounding: 74 }, { part: 1, index: 0, sounding: 86 }]);
    expect(v.find((x) => x.part === 1)).toMatchObject({ verdict: 'hit', byRule: 'collision' });
  });
});

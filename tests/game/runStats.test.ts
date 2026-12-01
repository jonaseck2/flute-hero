import { describe, expect, it } from 'vitest';
import { statsOfRun, type RunJudgement } from '../../src/game/runStats';
import type { Grade } from '../../src/game/grading';
import type { ToneSample } from '../../src/game/tone';
import { LIBRARY } from '../../src/library/songs';
import { LEVELS } from '../../src/game/levels';
import { renderPerformance } from '../helpers/virtualPlayer';
import { playOffline } from '../helpers/playOffline';

const notes = [{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 1 }, { midi: 71, beat: 2, beats: 1 }, { midi: 72, beat: 3, beats: 1 }];
const song = { notes };
const j = (index: number, grade: Grade | null, dtMs: number | null = null, firstTry = true): RunJudgement => ({
  kind: 'hit', index, expected: notes[index]!.midi, played: notes[index]!.midi, firstTry, grade, points: 0, multiplier: 1, dtMs,
});
const tone = (squeak: boolean): ToneSample => ({ midi: 67, cents: 3, wobble: 4, clarity: 1, attack: 1, squeak });

describe('statsOfRun', () => {
  it('Practice: firstTry only for perfect, squeak from the tone, one entry per note', () => {
    const s = statsOfRun(song, [j(0, 'perfect'), j(1, 'good'), j(2, 'perfect')], [tone(true), null, tone(false), null], 'practice');
    expect(s.map((x) => x.firstTry)).toEqual([true, false, true, false]);
    expect(s.map((x) => x.squeak)).toEqual([true, false, false, false]);
    expect(s.map((x) => x.grade)).toEqual(['perfect', 'good', 'perfect', null]);
    expect(s[1]!.prevMidi).toBe(67);
  });
  it('Play-along: firstTry is the judgement\'s own, false for an unjudged note; dtMs is kept', () => {
    const s = statsOfRun(song, [j(0, 'perfect', -10), j(1, 'close', 300, false), j(2, 'good', 90)], [], 'playalong');
    expect(s.map((x) => x.firstTry)).toEqual([true, false, true, false]);
    expect(s.map((x) => x.dtMs)).toEqual([-10, 300, 90, null]);
  });
  it('Play-along: a hit after a wrong note is not a first try, whatever its grade', () => {
    const s = statsOfRun(song, [j(0, 'perfect', 0, false), j(1, 'good', 0, true)], [], 'playalong');
    expect(s.map((x) => x.firstTry)).toEqual([false, true, false, false]);
  });
  it('slur is true only for a judgement whose onset was slurred', () => {
    const s = statsOfRun(song, [{ ...j(0, 'perfect'), slur: true }, j(1, 'perfect'), { ...j(2, 'perfect'), slur: false }], [], 'practice');
    expect(s.map((x) => x.slur)).toEqual([true, false, false, false]);
  });
  it('keeps stats in the stored song pitch', () => {
    const s = statsOfRun(song, [], [], 'practice', 2);
    expect(s.map((x) => x.midi)).toEqual([65, 67, 69, 70]);
    expect(s[1]!.prevMidi).toBe(65);
  });
});

describe('playOffline', () => {
  const s = LIBRARY[0]!;
  for (const mode of ['practice', 'playalong'] as const) {
    it(`${mode}: a clean render gives every firstTry true and 3 stars`, () => {
      const level = 'medium';
      const audio = renderPerformance(s, { tempo: mode === 'playalong' ? LEVELS[level].tempo : 1 });
      const r = playOffline(s, audio, 48000, mode, level);
      expect(r.stats).toHaveLength(s.notes.length);
      expect(r.stats.every((x) => x.firstTry)).toBe(true);
      expect(r.stars).toBe(3);
    });
  }
});

import { describe, it, expect } from 'vitest';
import { report, type Answer } from '../../src/nameThatTune/quiz';

const a = (songId: string, version: Answer['version'], self: number, correct: boolean, listener: string): Answer => ({
  songId, version, self, answer: correct ? songId : 'x', correct, listener,
});

describe('report', () => {
  it('counts asked and correct per version', () => {
    const r = report([
      a('s1', 'original', 1, true, 'A'), a('s2', 'original', 1, true, 'A'),
      a('s1', 'easy', 0.8, true, 'A'), a('s2', 'easy', 0.7, false, 'A'),
      a('s1', 'heavy', 0.5, false, 'A'),
    ]);
    expect(r.versions).toEqual([
      { version: 'original', asked: 2, correct: 2 },
      { version: 'easy', asked: 2, correct: 1 },
      { version: 'heavy', asked: 1, correct: 0 },
    ]);
  });

  it('names the lowest self that most listeners got right, "I don\'t know" counting as wrong', () => {
    const r = report([
      a('s1', 'heavy', 0.5, true, 'A'), a('s1', 'heavy', 0.5, false, 'B'), a('s1', 'heavy', 0.5, false, 'C'), // 1 of 3
      a('s2', 'easy', 0.7, true, 'A'), a('s2', 'easy', 0.7, true, 'B'), a('s2', 'easy', 0.7, false, 'C'), // 2 of 3
      a('s3', 'easy', 0.9, true, 'A'),
    ]);
    expect(r.lowestSelf).toBe(0.7);
  });

  it('gives null without answers or without a majority', () => {
    expect(report([])).toEqual({ versions: [
      { version: 'original', asked: 0, correct: 0 },
      { version: 'easy', asked: 0, correct: 0 },
      { version: 'heavy', asked: 0, correct: 0 },
    ], lowestSelf: null });
  });
});

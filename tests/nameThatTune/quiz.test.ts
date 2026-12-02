import { describe, it, expect } from 'vitest';
import { LIBRARY } from '../../src/library/songs';
import { easyVersion } from '../../src/game/easyVersion';
import { LEVELS } from '../../src/game/levels';
import { makeQuiz } from '../../src/nameThatTune/quiz';

const folds = new Set(LIBRARY.filter((s) => easyVersion(s, LEVELS.easy.tempo).folded > 0).map((s) => s.id));
const BG = ['british-grenadiers', 'british-grenadiers-song'];

describe('makeQuiz', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(makeQuiz(LIBRARY, 7)).toEqual(makeQuiz(LIBRARY, 7));
    expect(makeQuiz(LIBRARY, 7)).not.toEqual(makeQuiz(LIBRARY, 8));
  });

  it('asks 12 items, only about songs whose Easy version folds something', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = makeQuiz(LIBRARY, seed);
      expect(q).toHaveLength(12);
      for (const it of q) expect(folds.has(it.songId)).toBe(true);
    }
  });

  it('gives 4 unique choices that include the right song, and never both British Grenadiers', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const it of makeQuiz(LIBRARY, seed)) {
        expect(it.choices).toHaveLength(4);
        expect(new Set(it.choices).size).toBe(4);
        expect(it.choices).toContain(it.songId);
        expect(it.choices.filter((c) => BG.includes(c)).length).toBeLessThanOrEqual(1);
        for (const c of it.choices) expect(LIBRARY.some((s) => s.id === c)).toBe(true);
      }
    }
  });

  it('spreads versions evenly and never repeats a song in the same version', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const q = makeQuiz(LIBRARY, seed);
      for (const v of ['original', 'easy', 'heavy']) expect(q.filter((i) => i.version === v)).toHaveLength(4);
      expect(new Set(q.map((i) => `${i.songId}:${i.version}`)).size).toBe(12);
    }
  });

  it('records a self-score: 1 for the original, below 1 for a reduced version', () => {
    for (const it of makeQuiz(LIBRARY, 3)) {
      if (it.version === 'original') expect(it.self).toBe(1);
      else {
        expect(it.self).toBeGreaterThan(0);
        expect(it.self).toBeLessThanOrEqual(1);
      }
    }
  });
});

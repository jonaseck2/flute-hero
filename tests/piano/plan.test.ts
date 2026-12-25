import { expect, it } from 'vitest';
import { pianoPlan } from '../../src/piano/plan';

it('the piano script: every key 60-86 once, notes in time order without overlap, about 3.5 minutes', () => {
  const p = pianoPlan();
  expect(p.slice(0, 27).map((s) => s.midi)).toEqual(Array.from({ length: 27 }, (_, i) => 60 + i));
  for (let i = 1; i < p.length; i++) expect(p[i]!.t).toBeGreaterThanOrEqual(p[i - 1]!.t + p[i - 1]!.hold - 1e-9);
  expect(p.every((s) => s.midi >= 60 && s.midi <= 86)).toBe(true);
  const end = p.at(-1)!.t;
  expect(end).toBeGreaterThan(180);
  expect(end).toBeLessThan(240);
});

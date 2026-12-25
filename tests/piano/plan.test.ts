import { expect, it } from 'vitest';
import { octaveCheck, pianoPlan } from '../../src/piano/plan';

it('the piano script: white keys first, notes in time order without overlap, under 2 minutes', () => {
  const p = pianoPlan();
  expect(p.slice(0, 9).map((s) => s.midi)).toEqual([60, 62, 64, 65, 67, 69, 71, 72, 74]);
  for (let i = 1; i < p.length; i++) expect(p[i]!.t).toBeGreaterThanOrEqual(p[i - 1]!.t + p[i - 1]!.hold - 1e-9);
  expect(p.every((s) => s.midi >= 60 && s.midi <= 86)).toBe(true);
  const end = p.at(-1)!.t;
  expect(end).toBeGreaterThan(80);
  expect(end).toBeLessThan(115);
});

it('a flat piano is tuning, an octave off is the wrong key', () => {
  expect(octaveCheck(59.57)).toBe('ok'); // the parent's piano: 43 cents flat
  expect(octaveCheck(58.5)).toBe('ok');
  expect(octaveCheck(47.57)).toBe('low'); // the same piano, one octave down (first take, 2026-12-25)
  expect(octaveCheck(71.57)).toBe('high');
  expect(octaveCheck(54)).toBe('other');
});

import { describe, it, expect } from 'vitest';
import type { Song } from '../../src/song/types';
import { stars } from '../../src/game/score';
import { hint } from '../../src/game/feedback';
import { Practice } from '../../src/game/practice';
import { PlayAlong } from '../../src/game/playalong';

const mk = (midis: number[], bpm = 60): Song => ({
  id: 's', title: 't', bpm, timeSig: [4, 4], pickupBeats: 0, keySig: 0,
  source: 'recorded', createdAt: 0,
  notes: midis.map((midi, i) => ({ midi, beat: i, beats: 1 })),
});
const on = (t: number, midi: number) => ({ type: 'onset' as const, t, midi });

describe('stars and hint', () => {
  it('thresholds', () => {
    expect(stars(9, 10)).toBe(3);
    expect(stars(7, 10)).toBe(2);
    expect(stars(6, 10)).toBe(1);
    expect(stars(0, 10)).toBe(1);
    expect(stars(0, 0)).toBe(1);
  });
  it('hints', () => {
    expect(hint(67, 69)).toBe('lower');
    expect(hint(67, 65)).toBe('higher');
    expect(hint(67, 67)).toBe('ok');
    expect(hint(67, 79)).toBe('squeak');
  });
});

describe('Practice', () => {
  it('wrong then right advances with firstTry false', () => {
    const p = new Practice(mk([67, 69]));
    const j1 = p.onEvent(on(0, 60))!;
    expect(j1.kind).toBe('wrong');
    expect(p.index).toBe(0);
    const j2 = p.onEvent(on(1, 67))!;
    expect(j2).toMatchObject({ kind: 'hit', index: 0, firstTry: false });
    expect(p.index).toBe(1);
  });
  it('perfect 10 gives 3 stars, streak 10', () => {
    const m = [67, 69, 71, 72, 74, 72, 71, 69, 67, 65];
    const p = new Practice(mk(m));
    m.forEach((x, i) => p.onEvent(on(i, x)));
    expect(p.done).toBe(true);
    expect(p.result()).toEqual({ stars: 3, firstTry: 10, total: 10, streak: 10 });
  });
  it('equal notes need two onsets; release ignored', () => {
    const p = new Practice(mk([67, 67]));
    p.onEvent(on(0, 67));
    expect(p.onEvent({ type: 'release', t: 0.5 })).toBeNull();
    expect(p.done).toBe(false);
    p.onEvent(on(1, 67));
    expect(p.done).toBe(true);
  });
  it('streak is the longest run', () => {
    const p = new Practice(mk([60, 62, 64, 65]));
    p.onEvent(on(0, 60)); p.onEvent(on(1, 99)); p.onEvent(on(2, 62));
    p.onEvent(on(3, 64)); p.onEvent(on(4, 65));
    expect(p.result()).toMatchObject({ firstTry: 3, streak: 2, stars: 2 });
  });
});

describe('PlayAlong', () => {
  it('factor 0.5 doubles noteTime, clamps', () => {
    expect(new PlayAlong(mk([60, 62]), 1).noteTime(1)).toBeCloseTo(1);
    expect(new PlayAlong(mk([60, 62]), 0.5).noteTime(1)).toBeCloseTo(2);
    expect(new PlayAlong(mk([60, 62]), 0.1).noteTime(1)).toBeCloseTo(2);
    expect(new PlayAlong(mk([60, 62]), 9).noteTime(1)).toBeCloseTo(1 / 1.2);
  });
  it('hit inside window, miss at 0.3 s late', () => {
    const a = new PlayAlong(mk([60, 62]), 1);
    expect(a.onEvent(on(0, 60), 0.2)).toMatchObject({ kind: 'hit', index: 0, firstTry: true });
    const b = new PlayAlong(mk([60, 62]), 1);
    expect(b.onEvent(on(0, 60), 0.3)).toBeNull();
  });
  it('wrong pitch in window is wrong, then right is not firstTry', () => {
    const a = new PlayAlong(mk([60]), 1);
    expect(a.onEvent(on(0, 70), 0.1)!.kind).toBe('wrong');
    expect(a.onEvent(on(0, 60), 0.2)).toMatchObject({ kind: 'hit', firstTry: false });
    expect(a.result().firstTry).toBe(0);
  });
  it('wrong onset then correct onset 0.1 s later is a hit (not firstTry), never missed', () => {
    const a = new PlayAlong(mk([60, 62]), 1); // note 1 at 1.0 s
    expect(a.onEvent(on(0, 70), 0.9)).toMatchObject({ kind: 'wrong', index: 1 });
    expect(a.onEvent(on(0, 62), 1.0)).toMatchObject({ kind: 'hit', index: 1, firstTry: false });
    expect(a.tick(5)).toEqual([0]);
    expect(a.result()).toMatchObject({ total: 2, firstTry: 0 });
  });
  it('tick reports skipped notes once', () => {
    const a = new PlayAlong(mk([60, 62]), 1);
    expect(a.tick(0.2)).toEqual([]);
    expect(a.tick(0.3)).toEqual([0]);
    expect(a.tick(0.4)).toEqual([]);
    expect(a.tick(5)).toEqual([1]);
    expect(a.done(5)).toBe(true);
    expect(a.result()).toMatchObject({ firstTry: 0, total: 2, stars: 1 });
  });
  it('repeated notes played 130 ms late each get their own slot (G-G-A eighths, 120 bpm)', () => {
    const song: Song = {
      ...mk([67, 67, 69], 120),
      notes: [67, 67, 69].map((midi, i) => ({ midi, beat: i * 0.5, beats: 0.5 })),
    };
    const a = new PlayAlong(song, 1);
    const js = song.notes.map((_, i) => a.onEvent(on(0, song.notes[i]!.midi), a.noteTime(i) + 0.13));
    expect(js.map((j) => j?.kind)).toEqual(['hit', 'hit', 'hit']);
    expect(js.map((j) => (j ? j.index : -1))).toEqual([0, 1, 2]);
    expect(a.result()).toMatchObject({ firstTry: 3, total: 3, stars: 3 });
  });
  it('a re-onset of a note just hit does not mark the pending neighbour missed', () => {
    const song: Song = { ...mk([60, 62], 120), notes: [60, 62].map((midi, i) => ({ midi, beat: i * 0.5, beats: 0.5 })) };
    const a = new PlayAlong(song, 1); // note 1 at 0.25 s
    expect(a.onEvent(on(0, 60), 0.05)).toMatchObject({ kind: 'hit', index: 0 });
    expect(a.onEvent(on(0, 60), 0.2)).toBeNull();
    expect(a.onEvent(on(0, 62), 0.3)).toMatchObject({ kind: 'hit', index: 1, firstTry: true });
  });
});

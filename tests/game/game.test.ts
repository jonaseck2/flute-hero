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
  it('hit inside window, no event at 0.45 s late', () => {
    const a = new PlayAlong(mk([60, 62]), 1);
    expect(a.onEvent(on(0, 60), 0.2)).toMatchObject({ kind: 'hit', index: 0, firstTry: true });
    const b = new PlayAlong(mk([60, 62]), 1);
    expect(b.onEvent(on(0, 60), 0.45)).toBeNull();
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
    expect(a.tick(0.3)).toEqual([]);
    expect(a.tick(0.4)).toEqual([]);
    expect(a.tick(0.5)).toEqual([0]);
    expect(a.tick(0.6)).toEqual([]);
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

describe('graded PlayAlong', () => {
  const easy = { perfectMs: 150, latencyMs: 0 };
  it('Easy: every note 140 ms late is perfect, score = sum of 100 x multiplier', () => {
    const song = mk([60, 62, 64, 65, 67, 69, 71, 72, 74, 76]);
    const a = new PlayAlong(song, 1, easy);
    const js = song.notes.map((n, i) => a.onEvent(on(0, n.midi), a.noteTime(i) + 0.14)!);
    expect(js.every((j) => j.grade === 'perfect')).toBe(true);
    expect(js.map((j) => j.multiplier)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 2, 2]);
    const s = a.summary();
    expect(s.score).toBe(8 * 100 + 2 * 200);
    expect(s.bestCombo).toBe(10);
    expect(s.mastery).toBe(1);
    expect(s.dts.every((d) => Math.abs(d - 140) < 1e-6)).toBe(true);
  });
  it('a neighbour note at the right time is close and leaves the note open; the right note then hits, not first try', () => {
    const a = new PlayAlong(mk([60]), 1, easy);
    expect(a.onEvent(on(0, 61), 0)).toMatchObject({ kind: 'close', index: 0, grade: 'close' });
    expect(a.onEvent(on(0, 60), 0.1)).toMatchObject({ kind: 'hit', index: 0, firstTry: false, grade: 'perfect' });
    expect(a.result().firstTry).toBe(0);
    expect(a.tick(5)).toEqual([]);
  });
  it('a right pitch 0.32 s late resolves as close', () => {
    const a = new PlayAlong(mk([60]), 1, easy);
    const j = a.onEvent(on(0, 60), 0.32)!;
    expect(j).toMatchObject({ kind: 'close', index: 0, grade: 'close', points: 10 });
    expect(a.tick(5)).toEqual([]);
    expect(a.summary().grades).toEqual(['close']);
    expect(a.summary().firstTry).toBe(0);
  });
  it('a hit on any unresolved note wins over a close', () => {
    // note 0 = 60 at 0 s, note 1 = 61 at 1 s. 61 at 0.8 s is a hit on note 1, not a neighbour-close of note 0.
    const a = new PlayAlong(mk([60, 61]), 1, easy);
    expect(a.onEvent(on(0, 61), 0.8)).toMatchObject({ kind: 'hit', index: 1 });
  });
  it('latencyMs 80 with every onset 80 ms late is all perfect on Hard', () => {
    const song = mk([60, 62, 64]);
    const a = new PlayAlong(song, 1, { perfectMs: 60, latencyMs: 80 });
    const js = song.notes.map((n, i) => a.onEvent(on(0, n.midi), a.noteTime(i) + 0.08)!);
    expect(js.map((j) => j.grade)).toEqual(['perfect', 'perfect', 'perfect']);
  });
  it('a miss steps the multiplier down and counts 0 in mastery', () => {
    const song = mk(Array.from({ length: 10 }, () => 60));
    const a = new PlayAlong(song, 1, easy);
    for (let i = 0; i < 8; i++) a.onEvent(on(0, 60), a.noteTime(i));
    expect(a.onEvent(on(0, 60), a.noteTime(8))).toMatchObject({ multiplier: 2 });
    expect(a.tick(20)).toEqual([9]);
    const s = a.summary();
    expect(s.grades[9]).toBeNull();
    expect(s.mastery).toBeCloseTo(0.9);
  });
  it('an onset 0.38 s early is ignored, the on-time onset after it still hits first try', () => {
    const a = new PlayAlong(mk([60, 60]), 1, easy);
    a.onEvent(on(0, 60), 0);
    expect(a.onEvent(on(0, 60), 0.62)).toBeNull();
    expect(a.onEvent(on(0, 60), 1.0)).toMatchObject({ kind: 'hit', index: 1, grade: 'perfect', firstTry: true });
    expect(a.summary().grades).toEqual(['perfect', 'perfect']);
    expect(a.result().firstTry).toBe(2);
  });
  it('an onset 0.3 s early then on time: hit, first try', () => {
    const a = new PlayAlong(mk([60]), 1, easy);
    expect(a.onEvent(on(0, 60), -0.3)).toBeNull();
    expect(a.onEvent(on(0, 60), 0)).toMatchObject({ kind: 'hit', firstTry: true });
  });
  it('a 3-semitone onset in the window is wrong', () => {
    const a = new PlayAlong(mk([60]), 1, easy);
    expect(a.onEvent(on(0, 63), 0)).toMatchObject({ kind: 'wrong', index: 0, grade: null });
  });
  it('a neighbour 2 semitones below is close', () => {
    const a = new PlayAlong(mk([60]), 1, easy);
    expect(a.onEvent(on(0, 58), 0)).toMatchObject({ kind: 'close', index: 0, grade: 'close' });
  });
  it('a late Close records a dts sample', () => {
    const a = new PlayAlong(mk([60]), 1, easy);
    a.onEvent(on(0, 60), 0.32);
    expect(a.summary().dts[0]).toBeCloseTo(320);
  });
  it('default options keep the old constructor working', () => {
    const a = new PlayAlong(mk([60]), 1);
    expect(a.onEvent(on(0, 60), 0.2)).toMatchObject({ kind: 'hit', grade: 'great' });
  });
});

describe('Practice grades and close hints', () => {
  it('first-try correct notes grade perfect, with 0 points and multiplier 1', () => {
    const p = new Practice(mk([67, 69, 71]));
    const js = [67, 69, 71].map((x, i) => p.onEvent(on(i, x))!);
    expect(js.map((j) => [j.kind, j.grade])).toEqual([['hit', 'perfect'], ['hit', 'perfect'], ['hit', 'perfect']]);
    expect(js.every((j) => j.points === 0 && j.multiplier === 1)).toBe(true);
    expect(p.result().stars).toBe(3);
  });
  it('a neighbour pitch returns close, keeps waiting and breaks first try', () => {
    const p = new Practice(mk([67, 69, 71]));
    p.onEvent(on(0, 67));
    p.onEvent(on(1, 69));
    const c = p.onEvent(on(2, 70))!;
    expect(c).toMatchObject({ kind: 'close', grade: 'close', index: 2, expected: 71, played: 70, firstTry: false });
    expect(p.index).toBe(2);
    expect(p.done).toBe(false);
    const h = p.onEvent(on(3, 71))!;
    expect(h).toMatchObject({ kind: 'hit', grade: 'good', index: 2, firstTry: false });
    expect(p.done).toBe(true);
  });
  it('a note two semitones above or below is close', () => {
    const p = new Practice(mk([67, 69]));
    expect(p.onEvent(on(0, 65))).toMatchObject({ kind: 'close', grade: 'close' });
    expect(p.onEvent(on(1, 69))).toMatchObject({ kind: 'close', grade: 'close' });
    expect(p.index).toBe(0);
  });
  it('a note three or more semitones off is wrong with grade null', () => {
    const p = new Practice(mk([67, 69]));
    expect(p.onEvent(on(0, 64))).toMatchObject({ kind: 'wrong', grade: null, points: 0, multiplier: 1 });
    expect(p.index).toBe(0);
  });
  it('a correct note after a close hit is never judged wrong', () => {
    const p = new Practice(mk([67]));
    expect(p.onEvent(on(0, 68))).toMatchObject({ kind: 'close' });
    expect(p.onEvent(on(1, 67))).toMatchObject({ kind: 'hit', grade: 'good', firstTry: false });
  });
});

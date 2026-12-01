import { describe, expect, it } from 'vitest';
import { PlayAlong } from '../../src/game/playalong';
import { teamInstrument } from '../../src/game/team';
import { INSTRUMENTS } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';

const mk = (midis: number[]): Song => ({
  id: 's', title: 't', bpm: 60, timeSig: [4, 4], pickupBeats: 0, keySig: 0, source: 'recorded', createdAt: 0,
  notes: midis.map((midi, i) => ({ midi, beat: i, beats: 1 })),
});
const on = (t: number, midi: number) => ({ type: 'onset' as const, t, midi });
const OPTS = { perfectMs: 100, latencyMs: 0 };

describe('PlayAlong octaveFold', () => {
  it('an onset 12 semitones up is a hit with fold on and not with fold off', () => {
    const folded = new PlayAlong(mk([67]), 1, { ...OPTS, octaveFold: true });
    expect(folded.onEvent(on(0, 79), 0)?.kind).toBe('hit');
    const plain = new PlayAlong(mk([67]), 1, OPTS);
    expect(plain.onEvent(on(0, 79), 0)?.kind).toBe('wrong');
  });
  it('an onset 12 semitones down is a hit with fold on', () => {
    const folded = new PlayAlong(mk([67]), 1, { ...OPTS, octaveFold: true });
    expect(folded.onEvent(on(0, 55), 0)?.kind).toBe('hit');
  });
  it('a neighbour 1 semitone off stays Close with fold on', () => {
    const folded = new PlayAlong(mk([67]), 1, { ...OPTS, octaveFold: true });
    const j = folded.onEvent(on(0, 68), 0)!;
    expect(j.kind).toBe('close');
    expect(j.grade).toBe('close');
    const octUp = new PlayAlong(mk([67]), 1, { ...OPTS, octaveFold: true });
    expect(octUp.onEvent(on(0, 80), 0)?.kind).toBe('close');
  });
});

describe('PlayAlong beating and sustain (fold on)', () => {
  // Notes 62 (t 0) and 64 (t 1). A re-onset of 62 at 0.8 s (a beat dip) is near note 64 and 2 semitones off it.
  it('a re-onset of the pitch just played is not a wrong or Close mark for the next note', () => {
    const t = new PlayAlong(mk([62, 64]), 1, { ...OPTS, octaveFold: true });
    expect(t.onEvent(on(0, 62), 0)?.kind).toBe('hit');
    expect(t.onEvent(on(0.8, 62), 0.8)).toBeNull();
    expect(t.summary().firstTry).toBe(1);
    const solo = new PlayAlong(mk([62, 64]), 1, OPTS);
    solo.onEvent(on(0, 62), 0);
    expect(solo.onEvent(on(0.8, 62), 0.8)?.kind).toBe('close');
  });
  it('a different wrong pitch is still wrong with fold on', () => {
    const t = new PlayAlong(mk([62, 70]), 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0, 62), 0);
    expect(t.onEvent(on(0.9, 66), 0.9)?.kind).toBe('wrong');
  });
  it('a repeated note whose dip was filled by another voice counts as hit when its pitch sounds', () => {
    const t = new PlayAlong(mk([62, 62]), 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0, 62), 0);
    expect(t.onSustain(62, 1.1)).toBeNull(); // 0.1 s after the note: a real onset may still come
    const j = t.onSustain(62, 1.25)!;
    expect(j.kind).toBe('hit');
    expect(j.index).toBe(1);
    expect(t.onEvent(on(1.15, 62), 1.15)).toBeNull(); // the onset the tracker confirms later is no wrong mark
    expect(t.tick(3)).toEqual([]);
    expect(t.summary().firstTry).toBe(2);
  });
  it('silence or another pitch is not credited, and off without fold', () => {
    const t = new PlayAlong(mk([62, 62]), 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0, 62), 0);
    expect(t.onSustain(64, 1.25)).toBeNull();
    expect(t.tick(3)).toEqual([1]);
    const off = new PlayAlong(mk([62, 62]), 1, OPTS);
    expect(off.onSustain(62, 1.25)).toBeNull();
  });
});

describe('teamInstrument', () => {
  it('spans the lowest fmin to the highest fmax and unions the ranges', () => {
    const t = teamInstrument([INSTRUMENTS.soprano, INSTRUMENTS.tenor]);
    expect(t.fmin).toBe(240);
    expect(t.fmax).toBe(2600);
    expect(t.range).toEqual([60, 86]);
    expect(t.writtenOffset).toBe(-12);
    expect(t.fingering).toBe(INSTRUMENTS.soprano.fingering);
    expect(teamInstrument([INSTRUMENTS.soprano, INSTRUMENTS.alto]).range).toEqual([60, 91]);
  });
});

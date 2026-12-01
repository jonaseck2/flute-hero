import { describe, expect, it } from 'vitest';
import { PlayAlong } from '../../src/game/playalong';
import { TeamSession, teamInstrument, teamTrackerRange } from '../../src/game/team';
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
    expect(t.onSustain(62, 1.1, [1.05])).toBeNull(); // 0.1 s after the note: a real onset may still come
    expect(t.onSustain(62, 1.2, [1.05])).toBeNull(); // 0.2 s: an onset this late can still grade Great
    const j = t.onSustain(62, 1.23, [1.05])!; // a level dip at 1.05 s is the evidence of an attempt
    expect(j.kind).toBe('hit');
    expect(j.index).toBe(1);
    expect(t.onEvent(on(1.15, 62), 1.15)).toBeNull(); // the onset the tracker confirms later is no wrong mark
    expect(t.tick(3)).toEqual([]);
    expect(t.summary().firstTry).toBe(2);
  });
  it('a note held through a repeated pitch is not credited for the repeat', () => {
    const t = new PlayAlong(mk([62, 62]), 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0, 62), 0);
    // The only evidence is the first note's own onset at 0 s, before the repeat's window (0.75 s).
    expect(t.onSustain(62, 1.36, [0])).toBeNull();
    expect(t.onSustain(62, 1.39, [0])).toBeNull();
    expect(t.tick(3)).toEqual([1]);
    expect(t.summary().firstTry).toBe(1);
  });
  it('a dip long after the note time (the gap before the next, different note) is no evidence for it', () => {
    const t = new PlayAlong(mk([62, 62]), 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0, 62), 0);
    expect(t.onSustain(62, 1.36, [0, 1.36])).toBeNull(); // 0.36 s after the note
    expect(t.onSustain(62, 1.36, [0, 1.05, 1.36])?.index).toBe(1); // an earlier dip in the window still counts
  });
  it('evidence at or before the earlier same-pitch note\'s hit does not credit the repeat', () => {
    // Notes 0.3 s apart: the repeat's window opens at 0.05 s, but the hit of note 0 at 0.1 s is later than this evidence.
    const song: Song = { ...mk([62, 62]), notes: [{ midi: 62, beat: 0, beats: 0.3 }, { midi: 62, beat: 0.3, beats: 0.3 }] };
    const t = new PlayAlong(song, 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0.1, 62), 0.1);
    expect(t.onSustain(62, 0.66, [0.08])).toBeNull();
    expect(t.onSustain(62, 0.66, [0.2])?.index).toBe(1);
  });
  it('silence or another pitch is not credited, and off without fold', () => {
    const t = new PlayAlong(mk([62, 62]), 1, { ...OPTS, octaveFold: true });
    t.onEvent(on(0, 62), 0);
    expect(t.onSustain(64, 1.36, [1.05])).toBeNull();
    expect(t.tick(3)).toEqual([1]);
    const off = new PlayAlong(mk([62, 62]), 1, OPTS);
    expect(off.onSustain(62, 1.36, [1.05])).toBeNull();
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

describe('teamTrackerRange', () => {
  it('widens by an octave each way and stays inside what the YIN band can report', () => {
    // Soprano + tenor: fmin 240 Hz is written 46.4 with the soprano's offset, so the octave below 60 (48) is reachable.
    expect(teamTrackerRange(teamInstrument([INSTRUMENTS.soprano, INSTRUMENTS.tenor]))).toEqual([48, 88]);
    // Soprano alone: fmin 400 Hz is written 55, fmax 2600 Hz written 88, so the full octave widening is not reachable.
    expect(teamTrackerRange(INSTRUMENTS.soprano)).toEqual([55, 88]);
  });
});

describe('TeamSession sustain', () => {
  const frame = (t: number, midi: number | null, db = -20) => ({ t, db: midi === null ? -90 : db, midi, cents: 0, clarity: midi === null ? 0 : 1 });
  const run = (at: (t: number) => ReturnType<typeof frame>, until: number) => {
    const s = new TeamSession(mk([62, 62]), [INSTRUMENTS.soprano], 1, OPTS, 0); // notes 62 at 0 s and 1 s
    const out = [];
    for (let t = 0; t <= until; t += 0.02) out.push(...s.push(at(t)));
    return out;
  };
  it('a glide through the pitch class (2 unconfirmed frames at 62 after a dip) credits nothing', () => {
    const out = run((t) => (t <= 0.9 || (t >= 1.3 && t < 1.34) ? frame(t, 62) : frame(t, null)), 1.38);
    expect(out.filter((j) => j.index === 1)).toEqual([]);
  });
  it('a 4 dB dip too shallow for the tracker, then the pitch sounding, is credited by the fallback', () => {
    const out = run((t) => frame(t, 62, t >= 0.96 && t < 1.0 ? -24 : -20), 1.4);
    expect(out.filter((j) => j.index === 1)).toHaveLength(1);
    expect(out.find((j) => j.index === 1)?.grade).toBe('good');
  });
  it('the same steady tone with no dip is not credited for the repeat', () => {
    const out = run((t) => frame(t, 62), 1.4);
    expect(out.filter((j) => j.index === 1)).toEqual([]);
  });
});

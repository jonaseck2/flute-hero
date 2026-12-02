import { describe, expect, it } from 'vitest';
import type { AnalysedFrame } from '../../src/audio/analyse';
import { createTuner, noteName } from '../../src/game/tunerModel';

const HOP = 0.0167;
let clock = 0;
const voiced = (midi: number, cents = 0): AnalysedFrame => ({ t: (clock += HOP), db: -20, midi, cents, clarity: 0.95 });
const silent = (): AnalysedFrame => ({ t: (clock += HOP), db: -90, midi: null, cents: 0, clarity: 0 });
const feed = (tuner: ReturnType<typeof createTuner>, frames: AnalysedFrame[]) => frames.reduce((_, f) => tuner.push(f), tuner.push(silent()));

describe('noteName', () => {
  it('names the written pitch with sharps only', () => {
    expect(noteName(79)).toBe('G5');
    expect(noteName(78)).toBe('F♯5');
    expect(noteName(60)).toBe('C4');
  });
});

describe('createTuner', () => {
  it('takes the median of the last 8 voiced frames, so one outlier frame does not move cents', () => {
    const t = createTuner();
    const frames = Array.from({ length: 10 }, () => voiced(79, 5));
    frames[9] = voiced(79, 45); // the newest frame: reading only the last frame would give 45
    const s = feed(t, frames);
    expect(s.midi).toBe(79);
    expect(s.cents).toBeCloseTo(5, 5);
  });

  it('needs 3 agreeing frames for a note change', () => {
    const t = createTuner();
    feed(t, Array.from({ length: 10 }, () => voiced(79)));
    expect(feed(t, [voiced(81), voiced(81)]).midi).toBe(79);
    expect(feed(t, [voiced(81)]).midi).toBe(81);
    // two agreeing frames, then a different one: the count restarts
    feed(t, [voiced(83), voiced(83), voiced(84)]);
    expect(feed(t, [voiced(83), voiced(83)]).midi).toBe(81);
  });

  it('holds the old note at +55 cents and switches when the new one passes 60', () => {
    const t = createTuner();
    feed(t, Array.from({ length: 10 }, () => voiced(79)));
    // 79 + 55 cents is frame midi 80 at -45 cents
    const held = feed(t, Array.from({ length: 6 }, () => voiced(80, -45)));
    expect(held.midi).toBe(79);
    expect(held.cents).toBeCloseTo(55, 5);
    const switched = feed(t, Array.from({ length: 6 }, () => voiced(80, -35)));
    expect(switched.midi).toBe(80);
    expect(switched.cents).toBeCloseTo(-35, 5);
  });

  it('goes idle after 300 ms of silence and keeps the note before that', () => {
    const t = createTuner();
    feed(t, Array.from({ length: 10 }, () => voiced(79, 3)));
    expect(feed(t, Array.from({ length: 10 }, silent)).midi).toBe(79); // 167 ms
    const s = feed(t, Array.from({ length: 12 }, silent)); // 367 ms
    expect(s).toMatchObject({ midi: null, level: 'idle', steady: false });
  });

  it('gives hz of the sounding pitch: written A5 on soprano is 1760 Hz', () => {
    const t = createTuner({ writtenOffset: 12 });
    const s = feed(t, Array.from({ length: 10 }, () => voiced(81)));
    expect(Math.abs(s.hz - 1760)).toBeLessThan(0.5);
    expect(s.level).toBe('sounding');
    const alto = feed(createTuner({ writtenOffset: 0 }), Array.from({ length: 10 }, () => voiced(81)));
    expect(Math.abs(alto.hz - 880)).toBeLessThan(0.5);
  });

  it('is steady at sigma 12 and not steady above', () => {
    const run = (a: number) => feed(createTuner(), Array.from({ length: 20 }, (_, i) => voiced(79, i % 2 ? a : -a)));
    expect(run(12).wobble).toBeCloseTo(12, 5);
    expect(run(12).steady).toBe(true);
    expect(run(13).steady).toBe(false);
    expect(run(0).steady).toBe(true);
  });

  it('reset clears the note', () => {
    const t = createTuner();
    feed(t, Array.from({ length: 10 }, () => voiced(79)));
    t.reset();
    expect(t.push(silent()).midi).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { createTracker } from '../../src/audio/pianoTracker';
import { NoteTracker } from '../../src/audio/tracker';
import { Practice } from '../../src/game/practice';
import { LIBRARY } from '../../src/library/songs';
import { PianoTuner, TUNE_KEYS } from '../../src/piano/tune';
import { INSTRUMENTS, tunedPiano } from '../../src/song/instruments';
import { runOffline } from '../helpers/offline';
import { renderPiano, rng, strike } from '../helpers/piano';

const SR = 48000;
const WIDE = { ...INSTRUMENTS.piano, fmin: 100 };

/** Four single keys through the detector the setup sheet uses. */
function tune(cents: number, octave = 0, keys: readonly number[] = TUNE_KEYS): ReturnType<PianoTuner['state']> {
  const a = new Float32Array(SR * 7);
  const r = rng(3);
  for (let i = 0; i < a.length; i++) a[i] = 0.0005 * (r() * 2 - 1);
  keys.forEach((k, i) => strike(a, SR, k + octave, 0.3 + i * 1.6, 1.2, { cents, r }));
  const t = new PianoTuner();
  for (const f of runOffline(a, SR, 800, WIDE)) t.push(f.midi === null ? null : f.midi + f.cents / 100);
  return t.state();
}

describe('piano closed loop', () => {
  it('measures the tuning from four keys within 10 cents, flat or sharp, past a semitone', () => {
    for (const c of [0, -43, -80, -130, 60]) {
      const s = tune(c);
      expect(s.cents, `piano at ${c}`).not.toBeNull();
      expect(Math.abs(s.cents! - c), `piano at ${c}`).toBeLessThanOrEqual(10); // the stretched partials of a real string read some cents sharp
    }
  });

  it('one octave down is the wrong key: a hint, never a tuning', () => {
    expect(tune(-43, -12, [60])).toEqual({ step: 0, hint: 'low', cents: null });
    expect(tune(-43, 12, [60])).toEqual({ step: 0, hint: 'high', cents: null });
  });

  it('a repeated key needs a hammer strike: pulsing strings add no notes, real repeats count', () => {
    const r = rng(5);
    const a = new Float32Array(SR * 9);
    for (let i = 0; i < a.length; i++) a[i] = 0.0005 * (r() * 2 - 1);
    // One long C with strings 14 cents apart (the level pulses), then four quick Gs.
    strike(a, SR, 60, 0.3, 4.5, { cents: 0, spread: 14, r, amp: 0.12 });
    for (let i = 0; i < 4; i++) strike(a, SR, 67, 5.6 + i * 0.5, 0.4, { cents: 0, r });
    const frames = runOffline(a, SR, 800, INSTRUMENTS.piano);
    const notes = (tr: NoteTracker): number[] => frames.flatMap((f) => tr.push(f)).flatMap((e) => (e.type === 'onset' ? [e.midi] : []));
    expect(notes(createTracker(INSTRUMENTS.piano))).toEqual([60, 67, 67, 67, 67]);
    expect(notes(new NoteTracker({ range: [60, 86] })).filter((m) => m === 60).length, 'the plain tracker hears false repeats').toBeGreaterThan(1);
  });

  it('six library songs on a piano 43 cents flat: 98 % of the notes, quick repeats included, and no stray notes', () => {
    let notes = 0;
    let found = 0;
    let extra = 0;
    for (const id of ['jingle-bells', 'var-tupp-ar-dod', 'broder-jakob', 'blinka-lilla-stjarna', 'amazing-grace', 'kling-klang']) {
      const song = LIBRARY.find((s) => s.id === id)!;
      const { audio, times } = renderPiano(song, { sampleRate: SR, cents: -43, tempo: 0.7 });
      const inst = tunedPiano(-43);
      const tr = createTracker(inst);
      const on = runOffline(audio, SR, 800, inst).flatMap((f) => tr.push(f)).flatMap((e) => (e.type === 'onset' ? [e] : []));
      song.notes.forEach((n, k) => {
        const at = on.findIndex((e) => e.midi === n.midi && Math.abs(e.t - times[k]!) < 0.15);
        if (at >= 0) { found++; on.splice(at, 1); }
      });
      notes += song.notes.length;
      extra += on.length;
    }
    expect(found / notes).toBeGreaterThanOrEqual(0.98);
    expect(extra).toBeLessThanOrEqual(2);
  });

  it('Practice plays Broder Jakob through on the first try', () => {
    const song = LIBRARY.find((s) => s.id === 'broder-jakob')!;
    const inst = tunedPiano(-43);
    const p = new Practice(song);
    const tr = createTracker(inst);
    for (const f of runOffline(renderPiano(song, { sampleRate: SR, cents: -43, tempo: 0.7 }).audio, SR, 800, inst)) for (const e of tr.push(f)) p.onEvent(e);
    expect(p.done).toBe(true);
    expect(p.result().stars).toBe(3);
  });
});

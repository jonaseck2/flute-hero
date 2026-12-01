import { describe, it, expect } from 'vitest';
import type { ToneFrame } from '../../src/audio/tracker';
import { RunToneLog, tonePct, TempoSteps, AirHold, needleCents } from '../../src/ui/toneModel';
import { transposeSong } from '../../src/song/transpose';
import { fitSong, INSTRUMENTS } from '../../src/song/instruments';
import { statsShift } from '../../src/ui/toneModel';
import { parseRoute, drillHref } from '../../src/ui/router';

const notes = [
  { midi: 67, beat: 0, beats: 1 },
  { midi: 66, beat: 1, beats: 2 },
  { midi: 66, beat: 3, beats: 1 },
];

/** 0.5 s of frames at `midi`, 10 ms apart, with the given cents and clarity. */
function held(midi: number, t0: number, cents = 0, clarity = 0.99): ToneFrame[] {
  const out: ToneFrame[] = [];
  for (let i = 0; i < 50; i++) out.push({ t: t0 + i * 0.01, db: -20, midi, cents, clarity });
  return out;
}

describe('RunToneLog', () => {
  it('credits an ended note to the note whose hit started it, and builds one stat per song note', () => {
    const log = new RunToneLog(notes);
    log.onHit(0, 'perfect', null, true);
    expect(log.onEnded(held(67, 0))).toEqual({ index: 0, clean: true });
    log.onHit(1, 'great', 140, true);
    expect(log.onEnded(held(66, 1, 40))).toEqual({ index: 1, clean: false });
    const st = log.stats('practice');
    expect(st).toHaveLength(3);
    expect(st[0]).toMatchObject({ midi: 67, prevMidi: null, grade: 'perfect', clean: true, dtMs: null, beats: 1, firstTry: true });
    expect(st[1]).toMatchObject({ midi: 66, prevMidi: 67, grade: 'great', clean: false, dtMs: 140, beats: 2 });
    expect(st[1]!.cents).toBeCloseTo(40, 5);
    expect(st[2]).toMatchObject({ midi: 66, prevMidi: 66, grade: null, clean: false, cents: 0, dtMs: null });
    expect(log.samples()).toHaveLength(2);
  });

  it('gives no tone to frames after a wrong note or a release', () => {
    const log = new RunToneLog(notes);
    log.onHit(0, 'perfect', null, true);
    log.onRelease();
    expect(log.onEnded(held(67, 0))).toBeNull();
    log.onWrong();
    expect(log.onEnded(held(60, 1))).toBeNull();
    expect(log.samples()).toHaveLength(0);
  });

  it('ignores ended frames at another pitch than the credited note', () => {
    const log = new RunToneLog(notes);
    log.onHit(0, 'perfect', null, true);
    expect(log.onEnded(held(72, 0))).toBeNull();
  });

  it('ignores an empty frame list', () => {
    const log = new RunToneLog(notes);
    log.onHit(0, 'perfect', null, true);
    expect(log.onEnded([])).toBeNull();
    expect(log.onEnded(held(67, 0))).toEqual({ index: 0, clean: true });
  });
});

describe('tonePct', () => {
  it('rounds the clean share; null without samples', () => {
    const s = (clean: boolean) => ({ midi: 60, cents: clean ? 0 : 40, wobble: 0, clarity: 1, attack: 1, squeak: false });
    expect(tonePct([s(true), s(true), s(false)])).toBe(67);
    expect(tonePct([])).toBeNull();
  });
});

describe('TempoSteps', () => {
  it('raises tempo 10 % after each clean unit of 8 notes, at most 3 times', () => {
    const t = new TempoSteps(8, 1);
    const ups: number[] = [];
    for (let i = 0; i < 48; i++) {
      const r = t.onHit(i, true);
      if (r !== null) ups.push(r);
    }
    expect(ups.map((x) => Math.round(x * 1000) / 1000)).toEqual([1.1, 1.21, 1.331]);
  });
  it('a unit with a second try does not step', () => {
    const t = new TempoSteps(8, 1);
    for (let i = 0; i < 8; i++) expect(t.onHit(i, i !== 3)).toBeNull();
    for (let i = 8; i < 15; i++) expect(t.onHit(i, true)).toBeNull();
    expect(t.onHit(15, true)).toBeCloseTo(1.1);
  });
});

describe('needleCents', () => {
  it('measures from the target note across semitones; null when off by more than 150 cents or silent', () => {
    expect(needleCents({ midi: 67, cents: 10 }, 67)).toBe(10);
    expect(needleCents({ midi: 68, cents: -40 }, 67)).toBe(60);
    expect(needleCents({ midi: 69, cents: 0 }, 67)).toBeNull();
    expect(needleCents({ midi: null, cents: 0 }, 67)).toBeNull();
  });
});

describe('AirHold', () => {
  it('is done after 4 s inside the band', () => {
    const h = new AirHold(4, 15);
    let done = false;
    for (let t = 0; t <= 4.05; t += 0.02) done = h.push(t, 5).done;
    expect(done).toBe(true);
  });
  it('a short slip outside the band is forgiven; a long one starts the hold over', () => {
    const h = new AirHold(4, 15);
    for (let t = 0; t < 2; t += 0.02) h.push(t, 0);
    h.push(2.0, 30);
    expect(h.push(2.1, 0).heldS).toBeGreaterThan(1.9);
    for (let t = 2.2; t < 2.8; t += 0.02) h.push(t, 30);
    expect(h.push(2.8, 0).heldS).toBeLessThan(0.1);
  });
  it('reports the direction outside the band', () => {
    const h = new AirHold(4, 15);
    expect(h.push(0, 20).dir).toBe('sharp');
    expect(h.push(0.1, -20).dir).toBe('flat');
    expect(h.push(0.2, 3).dir).toBe('in');
    expect(h.push(0.3, null).dir).toBe('none');
  });
});

describe('drill route', () => {
  it('round-trips a song id', () => {
    expect(parseRoute(drillHref('a b'))).toEqual({ name: 'drill', id: 'a b' });
    expect(parseRoute('#/drill/xyz')).toEqual({ name: 'drill', id: 'xyz' });
  });
});

describe('RunToneLog firstTry', () => {
  it('stores whether a hit needed retries', () => {
    const log = new RunToneLog([{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 1 }]);
    log.onHit(0, 'good', null, false);
    log.onHit(1, 'perfect', null, true);
    expect(log.stats('practice').map((s) => s.firstTry)).toEqual([false, true]);
  });
});

describe('RunToneLog stats pitch', () => {
  it('stores stats in original pitch by subtracting the fit shift', () => {
    const s = new RunToneLog(notes, 12).stats('practice');
    expect(s.map((x) => x.midi)).toEqual([55, 54, 54]);
    expect(s.map((x) => x.prevMidi)).toEqual([null, 55, 54]);
  });
  it('shift defaults to 0', () => {
    expect(new RunToneLog(notes).stats('practice')[0]!.midi).toBe(67);
  });
});

describe('run stats in stored pitch', () => {
  it('a song transposed +2 on alto yields the stats of the untransposed song', () => {
    const alto = INSTRUMENTS.alto;
    const stored = { id: 's', title: 's', bpm: 100, notes, timeSig: [4, 4] as [4, 4], pickupBeats: 0, keySig: 0, source: 'recorded' as const, createdAt: 0 };
    const run = (key: number) => {
      const fit = fitSong(transposeSong(stored, key), alto);
      const log = new RunToneLog(fit.song.notes, statsShift(key, fit.shift, false));
      return log.stats('practice');
    };
    expect(run(2)).toEqual(run(0));
    expect(run(0).map((s) => s.midi)).toEqual(notes.map((n) => n.midi));
  });
  it('a drill shift is already the total', () => {
    expect(statsShift(5, 7, true)).toBe(7);
  });
});

describe('RunToneLog slur', () => {
  it('passes the detected onset articulation into the stats', () => {
    const log = new RunToneLog([{ midi: 67, beat: 0, beats: 1 }, { midi: 69, beat: 1, beats: 1 }]);
    log.onHit(0, 'perfect', null, true);
    log.onHit(1, 'perfect', null, true, true);
    expect(log.stats('practice').map((s) => s.slur)).toEqual([false, true]);
  });
});

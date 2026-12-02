import { describe, it, expect, vi } from 'vitest';
import { parseRoute, tunerHref } from '../../src/ui/router';
import { zoneOf, steadyValue, tunerRouteOn, createTunerSession, REF_TAIL_MS } from '../../src/ui/tunerScreen';
import { TONE } from '../../src/game/toneConfig';
import { createTuner } from '../../src/game/tunerModel';
import type { AnalysedFrame } from '../../src/audio/analyse';

describe('tuner route', () => {
  it('reads #/tuner and builds the href', () => {
    expect(parseRoute('#/tuner')).toEqual({ name: 'tuner' });
    expect(parseRoute(tunerHref())).toEqual({ name: 'tuner' });
    expect(parseRoute('#/tuner/x')).toEqual({ name: 'list' });
  });
  it('falls back to the list when the feature is off', () => {
    expect(tunerRouteOn(false)).toBe(false);
    expect(tunerRouteOn(true)).toBe(true);
  });
});

describe('needle zone and steady meter', () => {
  it('is in at ±10 cents and out at 10.1', () => {
    expect(zoneOf(10)).toBe('in');
    expect(zoneOf(-10)).toBe('in');
    expect(zoneOf(0)).toBe('in');
    expect(zoneOf(10.1)).toBe('out');
    expect(zoneOf(-10.1)).toBe('out');
  });
  it('maps wobble to 100 at zero and 0 at WOBBLE_MAX', () => {
    expect(steadyValue(0)).toBe(100);
    expect(steadyValue(TONE.wobble / 2)).toBe(50);
    expect(steadyValue(TONE.wobble)).toBe(0);
    expect(steadyValue(TONE.wobble * 3)).toBe(0);
  });
});

describe('reference tone gate (the speaker is never measured)', () => {
  const frame = (t: number): AnalysedFrame => ({ t, db: -20, midi: 79, cents: 0, clarity: 1, masked: false });
  it('delivers no frame between the playRef call and 150 ms after it resolves', async () => {
    vi.useFakeTimers();
    try {
      const subs = new Set<(f: AnalysedFrame) => void>();
      const mic = { frames: (cb: (f: AnalysedFrame) => void) => { subs.add(cb); return () => subs.delete(cb); } };
      const tuner = createTuner({ writtenOffset: 12 });
      const push = vi.spyOn(tuner, 'push');
      let end!: () => void;
      const playRef = vi.fn(() => new Promise<void>((r) => { end = r; }));
      const s = createTunerSession({ mic, tuner, onState: () => undefined, playRef });
      const emit = (t: number) => subs.forEach((cb) => cb(frame(t)));
      emit(0);
      expect(push).toHaveBeenCalledTimes(1);
      const p = s.playReference(91);
      expect(playRef).toHaveBeenCalledWith(91);
      emit(1);
      await vi.advanceTimersByTimeAsync(2000);
      emit(2);
      end();
      await p;
      await vi.advanceTimersByTimeAsync(REF_TAIL_MS - 1);
      emit(3);
      expect(push).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      emit(4);
      expect(push).toHaveBeenCalledTimes(2);
      s.dispose();
      expect(subs.size).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { perfTimeOf, startDrums } from '../../src/audio/drumPlayer';
import { DrumMask } from '../../src/audio/drumMask';
import { DRUM_MASK_MS } from '../../src/audio/drumConfig';
import { barPattern } from '../../src/audio/drums';
import type { Song } from '../../src/song/types';

describe('perfTimeOf', () => {
  it('does not add latency to a real output timestamp', () => {
    const ts = { contextTime: 10, performanceTime: 5000, latency: 0 };
    expect(perfTimeOf(12.5, ts)).toBeCloseTo(7.5, 9);
    expect(perfTimeOf(10, ts)).toBeCloseTo(5, 9);
  });
  it('adds the carried latency for the fallback pairing', () => {
    expect(perfTimeOf(12.5, { contextTime: 10, performanceTime: 5000, latency: 0.04 })).toBeCloseTo(7.54, 9);
  });
});

const song: Song = {
  id: 't', title: 't', bpm: 120, timeSig: [4, 4], pickupBeats: 0,
  notes: Array.from({ length: 16 }, (_, i) => ({ beat: i, beats: 1, midi: 72 })),
} as unknown as Song;

type Started = { when: number; stopped: boolean };

function fakeAudio(opts: { outputLatency?: number; baseLatency?: number; ts: { contextTime: number; performanceTime: number } }) {
  const started: Started[] = [];
  const state = { now: 0 };
  const ctxs: { outputLatency?: number }[] = [];
  class FakeCtx {
    constructor() { ctxs.push(this); }
    sampleRate = 8000;
    destination = {};
    get currentTime() { return state.now; }
    outputLatency = opts.outputLatency;
    baseLatency = opts.baseLatency;
    getOutputTimestamp() { return opts.ts; }
    createBuffer(_c: number, n: number) { return { length: n, copyToChannel() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createBufferSource() {
      const rec: Started = { when: -1, stopped: false };
      started.push(rec);
      return { buffer: null, connect() {}, start(w: number) { rec.when = w; }, stop() { rec.stopped = true; } };
    }
    close() { return Promise.resolve(); }
    resume() { return Promise.resolve(); }
  }
  vi.stubGlobal('AudioContext', FakeCtx);
  return { started, state, ctxs };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('startDrums', () => {
  it('maps hits with a real output timestamp without adding latency', () => {
    vi.useFakeTimers();
    const { state } = fakeAudio({ outputLatency: 0.05, ts: { contextTime: 0, performanceTime: 1 } });
    const mask = new DrumMask();
    const add = vi.spyOn(mask, 'add');
    const h = startDrums({ song, tempo: 1, startPerfS: 0.5, tier: () => 1, volume: 1, mask });
    state.now = 0.4; vi.advanceTimersByTime(25);
    h.stop();
    // ts: context 0 = perf 0.001 s, so beat 0 at perf 0.5 is context 0.499 and maps back to 0.5
    expect(add.mock.calls[0]![0]).toBeCloseTo(0.5, 6);
  });

  it('reads the latency at each scheduling pass, not once at start', () => {
    vi.useFakeTimers();
    const { state, ctxs } = fakeAudio({ outputLatency: 0, baseLatency: 0.01, ts: { contextTime: 0, performanceTime: 0 } });
    vi.spyOn(performance, 'now').mockImplementation(() => state.now * 1000);
    const mask = new DrumMask();
    const add = vi.spyOn(mask, 'add');
    const h = startDrums({ song, tempo: 1, startPerfS: 0.5, tier: () => 1, volume: 1, mask });
    ctxs[0]!.outputLatency = 0.08; // the browser reports it only after the stream runs
    for (let i = 0; i < 40; i++) { state.now += 0.025; vi.advanceTimersByTime(25); }
    h.stop();
    const hits = add.mock.calls.map((c) => c[0]);
    // bar 0 starts at 0.5 and is scheduled within the later passes, so its hit carries 0.08 + 0.01
    expect(hits[0]!).toBeCloseTo(0.59, 6);
  });

  it('reads the tier at each bar start and masks every hit at its mapped performance time', () => {
    vi.useFakeTimers();
    const { started, state } = fakeAudio({ outputLatency: 0.05, ts: { contextTime: 0, performanceTime: 0 } });
    vi.spyOn(performance, 'now').mockImplementation(() => state.now * 1000);
    const asked: number[] = [];
    const mask = new DrumMask();
    const add = vi.spyOn(mask, 'add');
    const tiers: (1 | 2 | 3 | 4)[] = [1, 2, 3];
    const h = startDrums({ song, tempo: 1, startPerfS: 0.5, tier: () => { asked.push(state.now); return tiers[asked.length - 1] ?? 4; }, volume: 0.5, mask });
    for (let i = 0; i < 400; i++) { state.now += 0.025; vi.advanceTimersByTime(25); }
    h.stop();
    // bar length 2 s at 120 bpm: bars start at 0.5, 2.5, 4.5, 6.5
    expect(asked.length).toBe(4);
    expect(asked[0]!).toBeGreaterThanOrEqual(0.5 - 0.151);
    expect(asked[0]!).toBeLessThanOrEqual(0.5);
    expect(asked[1]!).toBeGreaterThan(2.3);
    expect(asked[1]!).toBeLessThanOrEqual(2.5 + 0.026);
    // first hit: beat 0 of bar 0 -> perf 0.5 + latency 0.05
    const first = add.mock.calls[0]![0];
    expect(first).toBeCloseTo(0.5 + 0.05, 6);
    // tier 1 bar has 1 hit, tier 2 bar has barPattern(...,2).length hits
    const perBar1 = barPattern([4, 4], 1, false).length;
    const perBar2 = barPattern([4, 4], 2, false).length;
    expect(add.mock.calls.length).toBeGreaterThanOrEqual(perBar1 + perBar2);
    expect(DRUM_MASK_MS).toBeGreaterThan(0);
    expect(started.every((s) => s.when >= 0)).toBe(true);
  });

  it('stop() cancels sources not yet played and ends the timer', () => {
    vi.useFakeTimers();
    const { started, state } = fakeAudio({ ts: { contextTime: 0, performanceTime: 0 } });
    vi.spyOn(performance, 'now').mockImplementation(() => state.now * 1000);
    const h = startDrums({ song, tempo: 1, startPerfS: 0.1, tier: () => 2, volume: 1, mask: null });
    state.now = 0.05; vi.advanceTimersByTime(25);
    const n = started.length;
    expect(n).toBeGreaterThan(0);
    h.stop();
    expect(started.every((s) => s.stopped)).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(started.length).toBe(n);
  });
});

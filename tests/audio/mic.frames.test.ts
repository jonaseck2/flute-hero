import { afterEach, describe, expect, it, vi } from 'vitest';

const calls = { n: 0 };
vi.mock('../../src/audio/analyse', async (orig) => {
  const real = await orig<typeof import('../../src/audio/analyse')>();
  return { ...real, analyseFrame: (...a: Parameters<typeof real.analyseFrame>) => { calls.n++; return real.analyseFrame(...a); } };
});

/** A fake browser: one microphone stream, an AudioContext of analysers, and an animation-frame queue run by hand. */
function stubBrowser(): () => void {
  let queue: (() => void)[] = [];
  const analyser = () => ({ fftSize: 2048, smoothingTimeConstant: 0, getFloatTimeDomainData: (b: Float32Array) => b.fill(0) });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  vi.stubGlobal('AudioContext', class { state = 'running'; sampleRate = 48000; createMediaStreamSource() { return { connect() {} }; } createAnalyser() { return analyser(); } close() { return Promise.resolve(); } });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => { queue.push(cb); return queue.length; });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  return () => { const q = queue; queue = []; q.forEach((cb) => cb()); };
}

afterEach(() => vi.unstubAllGlobals());

describe('openMic analysis', () => {
  it('runs analyseFrame only while a frame subscriber exists (Duet listens to buffers only)', async () => {
    const step = stubBrowser();
    const { openMic } = await import('../../src/audio/mic');
    const mic = await openMic();
    const offBuf = mic.buffers(4096, () => undefined);
    calls.n = 0;
    for (let i = 0; i < 5; i++) step();
    expect(calls.n).toBe(0);
    const off = mic.frames(() => undefined);
    for (let i = 0; i < 5; i++) step();
    expect(calls.n).toBe(5);
    off();
    offBuf();
    mic.close();
  });
});

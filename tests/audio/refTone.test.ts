import { describe, expect, it } from 'vitest';
import { playRef } from '../../src/audio/refTone';

// Final review 2026-12-02: leaving the tuner must stop the reference tone, not let it ring 2 s over the next screen.
function fakeCtx(): { ctx: AudioContext; closed: () => boolean } {
  let closed = false;
  const node = () => ({ connect: (n: unknown) => n, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, frequency: { value: 0 }, start() {}, stop() {}, type: 'sine' });
  const ctx = { state: 'running', currentTime: 0, destination: {}, createGain: node, createOscillator: node, close: async () => { closed = true; } };
  return { ctx: ctx as unknown as AudioContext, closed: () => closed };
}

describe('playRef', () => {
  it('stops at once and closes its context when the signal aborts', async () => {
    const { ctx, closed } = fakeCtx();
    const stop = new AbortController();
    const t0 = Date.now();
    const done = playRef(91, ctx, stop.signal);
    setTimeout(() => stop.abort(), 50);
    await done;
    expect(Date.now() - t0).toBeLessThan(500);
    expect(closed()).toBe(true);
  });
});

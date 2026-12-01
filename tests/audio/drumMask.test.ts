import { describe, it, expect } from 'vitest';
import { DrumMask } from '../../src/audio/drumMask';
import { analyseFrame } from '../../src/audio/analyse';
import { SOPRANO } from '../../src/song/instruments';

describe('DrumMask', () => {
  it('covers h, h + 30 ms, not h + 31 ms, not before h', () => {
    const m = new DrumMask();
    m.add(1);
    expect(m.covers(1)).toBe(true);
    expect(m.covers(1.03)).toBe(true);
    expect(m.covers(1.031)).toBe(false);
    expect(m.covers(0.999)).toBe(false);
  });
  it('prune drops expired hits only', () => {
    const m = new DrumMask();
    m.add(1);
    m.add(2);
    m.prune(1.5);
    expect(m.covers(1.01)).toBe(false);
    expect(m.covers(2.01)).toBe(true);
  });
  it('analyseFrame: masked false without a mask, true inside the window', () => {
    const buf = new Float32Array(2048);
    expect(analyseFrame(buf, 48000, 1).masked).toBe(false);
    const m = new DrumMask();
    m.add(1);
    expect(analyseFrame(buf, 48000, 1.01, SOPRANO, m).masked).toBe(true);
    expect(analyseFrame(buf, 48000, 1.1, SOPRANO, m).masked).toBe(false);
  });
});

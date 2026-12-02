import { describe, expect, it } from 'vitest';
import { yin } from '../../src/audio/yin';

// A pure sine must read within 0.3 cents across the soprano's sounding range at both common rates.
// Before 2026-12-02 the vertex was taken on the normalised curve: +1.0 to +1.8 cents at 2349 Hz.
describe('yin interpolation bias', () => {
  for (const sr of [44100, 48000]) {
    it(`pure sine within 0.3 cents at ${sr} Hz`, () => {
      const rows: string[] = [];
      let worst = 0;
      for (let midi = 72; midi <= 98; midi++) {
        const f = 440 * 2 ** ((midi - 69) / 12);
        for (const ph of [0, 0.3, 0.7]) {
          const buf = new Float32Array(2048);
          for (let i = 0; i < buf.length; i++) buf[i] = 0.5 * Math.sin(2 * Math.PI * f * i / sr + ph * 2 * Math.PI);
          const r = yin(buf, sr);
          expect(r).not.toBeNull();
          const cents = 1200 * Math.log2(r!.freq / f);
          worst = Math.max(worst, Math.abs(cents));
          if (ph === 0) rows.push(`${midi}:${cents.toFixed(2)}`);
        }
      }
      console.log(`yin bias ${sr} Hz, max ${worst.toFixed(2)} cents`, rows.join(' '));
      expect(worst).toBeLessThanOrEqual(0.3);
    });
  }
});

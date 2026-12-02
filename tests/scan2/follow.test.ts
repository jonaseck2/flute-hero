import { describe, expect, it } from 'vitest';
import { staffLines } from '../../src/scan2/pitch';
import { STRIP_SPACING, followStrip, fromStrip, toStrip } from '../../src/scan2/strip';

// A staff (spacing 24 px) rising 2.5 spacings across the page and bending, as on dev photo f6b69d11.
const d = 24, w = 2000, h = 400;
const bottom = (x: number) => 260 - (60 * x) / w - 12 * Math.sin((Math.PI * x) / w);
function page() {
  const data = new Uint8Array(w * h).fill(255);
  for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) for (const t of [0, 1]) data[(Math.round(bottom(x) - k * d) + t) * w + x] = 0;
  return { w, h, data };
}

describe('followStrip', () => {
  it('straightens a sloping, bending staff into the middle of the strip', () => {
    const { strip, lineBox } = followStrip(page(), [100, 100, 1900, 290], d);
    const L = staffLines(strip, lineBox, STRIP_SPACING);
    const mid = (lineBox[1] + lineBox[3]) / 2;
    for (const u of [50, 0.25 * strip.w, 0.5 * strip.w, 0.75 * strip.w, strip.w - 50]) {
      expect(Math.abs(L.bottomAt(u) - 2 * L.spacingAt(u) - mid)).toBeLessThan(STRIP_SPACING / 4);
    }
  });
  it('maps page points to the strip and back', () => {
    const { tf } = followStrip(page(), [100, 100, 1900, 290], d);
    for (const x of [150, 1000, 1850]) {
      const y = bottom(x) - 2 * d;
      const [u, v] = toStrip(tf, x, y);
      const [x2, y2] = fromStrip(tf, u, v);
      expect(Math.abs(x2 - x)).toBeLessThan(1e-6);
      expect(Math.abs(y2 - y)).toBeLessThan(1.5);
      expect(Math.abs(v - 80)).toBeLessThan(STRIP_SPACING / 4);   // the staff centre sits mid-strip everywhere
    }
  });
});

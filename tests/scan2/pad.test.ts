import { describe, expect, it } from 'vitest';
import { padToAspect } from '../../src/scan2/deskew';

describe('padToAspect (twin of deskew.pad_to_aspect)', () => {
  it('pads a wide one-line crop top and bottom with the border colour', () => {
    const w = 2800, h = 200;
    const data = new Uint8Array(w * h).fill(180);
    data.fill(0, 90 * w, 110 * w);
    const { img, top, left } = padToAspect({ w, h, data });
    expect([img.w, img.h, top, left]).toEqual([3080, 1540, 670, 140]);
    expect(img.data[0]).toBe(180);
    expect(img.data[(top + 100) * img.w + left + 5]).toBe(0);
    expect(img.data[(top + 89) * img.w + left + 5]).toBe(180);
    expect(img.data[(top + 100) * img.w + left - 1]).toBe(180);   // side margin: the staff no longer touches the edge
    expect(img.data[(top + 100) * img.w + left + w - 1]).toBe(0);
  });
  it('pads a wide page top and bottom only (no side margin below 4:1)', () => {
    const { img, top, left } = padToAspect({ w: 2842, h: 1327, data: new Uint8Array(2842 * 1327).fill(200) });
    expect([img.w, img.h, top, left]).toEqual([2842, 1421, 47, 0]);
  });
  it('leaves a page-shaped image alone', () => {
    const g = { w: 1200, h: 900, data: new Uint8Array(1200 * 900) };
    const { img, top, left } = padToAspect(g);
    expect(img).toBe(g);
    expect([top, left]).toEqual([0, 0]);
  });
});

import { describe, expect, it } from 'vitest';
import { mergeStaves } from '../../src/scan2/scan';

const box = (x0: number, y0: number, x1: number, y1: number, score = 0.9) => ({ x0, y0, x1, y1, cls: 0, score });

describe('mergeStaves', () => {
  it('merges one staff split into two vertically overlapping boxes', () => {
    // fixture 5-text: 518..616 at 0.47 and 584..671 at 0.42 over one staff -> every note read twice
    const out = mergeStaves([box(357, 584, 2788, 671, 0.42), box(352, 518, 2788, 616, 0.47), box(265, 1053, 1292, 1113, 0.94)]);
    expect(out.map((d) => [d.x0, d.y0, d.x1, d.y1, d.score])).toEqual([[352, 518, 2788, 671, 0.47], [265, 1053, 1292, 1113, 0.94]]);
  });
  it('keeps separate staves, sorted top to bottom', () => {
    const out = mergeStaves([box(140, 438, 1808, 513), box(144, 175, 1803, 250), box(141, 702, 775, 777)]);
    expect(out.map((d) => d.y0)).toEqual([175, 438, 702]);
  });
  it('keeps side-by-side boxes on the same height apart (no horizontal overlap)', () => {
    expect(mergeStaves([box(0, 100, 500, 180), box(600, 110, 1100, 190)])).toHaveLength(2);
  });
  it('reads side-by-side boxes left to right, whichever starts higher', () => {
    const out = mergeStaves([box(600, 100, 1100, 180), box(0, 110, 500, 190)]);
    expect(out.map((d) => d.x0)).toEqual([0, 600]);
  });
  it('merges one staff split side by side with a small gap (whole photo 103c32be)', () => {
    const out = mergeStaves([box(1762, 2018, 2274, 2134), box(439, 2035, 1756, 2158), box(364, 2573, 2353, 2694)]);
    expect(out.map((d) => [d.x0, d.y0, d.x1, d.y1])).toEqual([[439, 2018, 2274, 2158], [364, 2573, 2353, 2694]]);
  });
});

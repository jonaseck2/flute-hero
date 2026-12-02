import { describe, expect, it } from 'vitest';
import { resizeArea, resizeLinear } from '../../src/scan2/image';
import { SYMBOL_CLASSES, NOTE_TYPES } from '../../src/scan2/classes';
import { decode, letterbox } from '../../src/scan2/detect';
import { estimateSkew, rotate } from '../../src/scan2/deskew';
import { headToPos, inBarAlterations, keySignature, midiOf, staffLines, type LineModel, type Sym } from '../../src/scan2/pitch';
import { repairBars } from '../../src/scan2/rhythm';
import { tiles, toStrip, fromStrip } from '../../src/scan2/strip';

const g = (w: number, h: number, v: number[]) => ({ w, h, data: Uint8Array.from(v) });
const flat = (bottom: number, d: number): LineModel => ({ bottomAt: () => bottom, spacingAt: () => d });

describe('classes', () => {
  it('keeps the Python order', () => {
    expect(SYMBOL_CLASSES.length).toBe(19);
    expect(SYMBOL_CLASSES[0]).toBe('noteheadBlack');
    expect(SYMBOL_CLASSES[12]).toBe('barline');
    expect(SYMBOL_CLASSES[18]).toBe('timeSig8');
    expect(NOTE_TYPES).toEqual(['whole', 'half', 'quarter', 'eighth', 'sixteenth']);
  });
});

describe('resize', () => {
  it('area: integer and fractional downscale (cv2.INTER_AREA weights)', () => {
    expect(Array.from(resizeArea(g(4, 1, [0, 100, 200, 100]), 2, 1).data)).toEqual([50, 150]);
    expect(Array.from(resizeArea(g(3, 1, [30, 60, 90]), 2, 1).data)).toEqual([40, 80]);
    expect(Array.from(resizeArea(g(2, 2, [0, 0, 0, 255]), 1, 1).data)).toEqual([64]);
  });
  it('area upscale is bilinear with half-pixel centres', () => {
    expect(Array.from(resizeArea(g(2, 1, [0, 100]), 4, 1).data)).toEqual([0, 25, 75, 100]);
    expect(Array.from(resizeLinear(g(2, 1, [0, 100]), 4, 1).data)).toEqual([0, 25, 75, 100]);
  });
});

describe('strip helpers', () => {
  it('tiles', () => {
    expect(tiles(900)).toEqual([0]);
    expect(tiles(1024)).toEqual([0]);
    expect(tiles(2000)).toEqual([0, 896, 976]);
  });
  it('toStrip and fromStrip are inverse', () => {
    const tf = { sx: 0.5, sy: 2, x0: 10, y0: 20 };
    const [u, v] = toStrip(tf, 110, 25);
    expect([u, v]).toEqual([50, 10]);
    expect(fromStrip(tf, u, v)).toEqual([110, 25]);
  });
});

describe('detect', () => {
  it('letterbox: r, top-left placement, pad 114, three identical channels, raw 0-255', () => {
    const img = g(4, 2, new Array(8).fill(200));
    const { data, r } = letterbox(img, 8, 8);
    expect(r).toBe(2);
    expect(data.length).toBe(3 * 8 * 8);
    for (const c of [0, 1, 2]) {
      expect(data[c * 64 + 0 * 8 + 0]).toBe(200);
      expect(data[c * 64 + 3 * 8 + 7]).toBe(200); // last image row/col
      expect(data[c * 64 + 4 * 8 + 0]).toBe(114); // below the image
    }
  });
  it('letterbox: r is the tighter side', () => {
    const { r } = letterbox(g(2, 4, new Array(8).fill(0)), 8, 16);
    expect(r).toBe(2);
  });
  it('decode: score = obj x max cls, boxes / r, class-aware NMS, conf filter', () => {
    const C = 2;
    const rows = [
      [20, 20, 10, 10, 0.9, 0.9, 0.1], // cls0, score .81
      [21, 21, 10, 10, 0.8, 0.8, 0.1], // cls0 overlapping, score .64 -> suppressed
      [21, 21, 10, 10, 0.9, 0.1, 0.9], // cls1 same place -> kept
      [60, 60, 10, 10, 0.2, 0.9, 0.1], // score .18 < conf
      [100, 100, 10, 10, 0.9, 0.9, 0.1], // cls0 far away -> kept
    ];
    const out = Float32Array.from(rows.flat());
    const d = decode(out, rows.length, C, 2, 0.3, 0.45);
    expect(d.length).toBe(3);
    expect(d[0]!.cls).toBe(0);
    expect(d[0]!.score).toBeCloseTo(0.81, 5);
    expect([d[0]!.x0, d[0]!.y0, d[0]!.x1, d[0]!.y1]).toEqual([7.5, 7.5, 12.5, 12.5]);
    expect(d.filter((x) => x.cls === 1).length).toBe(1);
  });
});

describe('pitch', () => {
  it('headToPos: one space below the bottom line is -2, one space above the top line is 10', () => {
    const L = flat(100, 10);
    expect(headToPos(110, 0, L)).toBe(-2);
    expect(headToPos(50, 0, L)).toBe(10);
    expect(headToPos(100, 0, L)).toBe(0);
    expect(headToPos(95, 0, L)).toBe(1);
  });
  it('headToPos follows a tilted staff', () => {
    const L: LineModel = { bottomAt: (x) => 100 + 0.02 * x, spacingAt: () => 10 };
    expect(headToPos(100 + 0.02 * 500 + 10, 500, L)).toBe(-2);
  });

  const L = flat(100, 10);
  const y = (pos: number) => 100 - pos * 5;
  const sym = (name: string, x: number, pos: number): Sym => ({ name, x, y: y(pos) });

  it('keySignature: two sharps on the F5 and C5 lines is 2', () => {
    const s = [sym('clefG', 20, 2), sym('accidentalSharp', 40, 8), sym('accidentalSharp', 52, 5), sym('noteheadBlack', 100, 3)];
    expect(keySignature(s, L)).toBe(2);
  });
  it('keySignature: flats are negative, accidentals after the first notehead are ignored, none is 0', () => {
    const s = [sym('clefG', 20, 2), sym('accidentalFlat', 40, 4), sym('noteheadBlack', 100, 3), sym('accidentalFlat', 130, 4)];
    expect(keySignature(s, L)).toBe(-1);
    expect(keySignature([sym('clefG', 20, 2), sym('noteheadBlack', 100, 3)], L)).toBe(0);
  });
  it('keySignature: stops at the time signature', () => {
    const s = [sym('clefG', 20, 2), sym('accidentalSharp', 40, 8), sym('timeSig4', 60, 6), sym('accidentalSharp', 80, 5), sym('noteheadBlack', 100, 3)];
    expect(keySignature(s, L)).toBe(1);
  });

  it('an in-bar sharp raises later notes on the same step until the bar line', () => {
    const notes = [
      { x: 50, pos: 3 },
      { x: 80, pos: 3 },
      { x: 90, pos: 4 },
      { x: 120, pos: 3 },
    ];
    const accs = [sym('accidentalSharp', 38, 3)];
    expect(inBarAlterations(notes, accs, [100], L)).toEqual([1, 1, undefined, undefined]);
  });
  it('a natural cancels a sharp inside the bar', () => {
    const notes = [{ x: 50, pos: 3 }, { x: 80, pos: 3 }, { x: 110, pos: 3 }];
    const accs = [sym('accidentalSharp', 38, 3), sym('accidentalNatural', 68, 3)];
    expect(inBarAlterations(notes, accs, [], L)).toEqual([1, 0, 0]);
  });
  it('midiOf applies key, alteration and natural', () => {
    expect(midiOf(0, 0, undefined)).toBe(64);
    expect(midiOf(0, 0, 1)).toBe(65);
    expect(midiOf(5, 2, undefined)).toBe(73); // C5 in D major
    expect(midiOf(5, 2, 0)).toBe(72); // natural cancels the key
    expect(midiOf(5, 2, 1)).toBe(73);
    expect(midiOf(-2, 0, undefined)).toBe(60);
  });
});

describe('staffLines and rotate', () => {
  it('finds a tilted staff: bottom line and spacing as functions of x', () => {
    const w = 400, h = 100;
    const data = new Uint8Array(w * h).fill(255);
    for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) data[Math.round(20 + k * 8 + 0.01 * x) * w + x] = 0;
    const L = staffLines({ w, h, data }, [0, 15, 400, 60]);
    expect(Math.abs(L.bottomAt(0) - 52.5)).toBeLessThan(0.7);
    expect(Math.abs(L.bottomAt(399) - 56.5)).toBeLessThan(0.7);
    expect(Math.abs(L.spacingAt(200) - 8)).toBeLessThan(0.3);
  });
  it('follows a bent staff (page curl) to within a quarter spacing', () => {
    // lines bend down 1.5 spacings in the middle: a straight fit misses by ~0.75 spacing there (a wrong note)
    const w = 1200, h = 140, d = 12;
    const data = new Uint8Array(w * h).fill(255);
    const bottom = (x: number) => 30 + 4 * d + 18 * Math.sin((Math.PI * x) / w);
    for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) data[Math.round(bottom(x) - k * d) * w + x] = 0;
    const L = staffLines({ w, h, data }, [0, 25, w, 100], d);
    for (const x of [100, 300, 600, 900, 1100]) expect(Math.abs(L.bottomAt(x) - bottom(x))).toBeLessThan(d / 4);
    expect(Math.abs(L.spacingAt(600) - d)).toBeLessThan(0.5);
  });
  it('does not lock one line off where a 12-spacing stretch makes a shifted comb score higher', () => {
    // dev photos: runs of notes off by +2..+7 semitones = the comb sitting a line off over several bands.
    // Over 12 spacings the bottom line fades and a beam runs one spacing above the top line: there the comb one
    // line up sees five dark rows, the true comb four. Known limit (TRACK_STEP 1, TRACK_COST 0.5, bands of 4
    // spacings): a stretch like this 24 spacings long does pull the track a line off.
    const d = 12, w = 12 * 6 * d, h = 140, top = 40;
    const data = new Uint8Array(w * h).fill(255);
    const shifted = (x: number) => x >= 30 * d && x < 42 * d;
    for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) if (!(k === 4 && shifted(x))) data[(top + k * d) * w + x] = 0;
    for (let x = 0; x < w; x++) if (shifted(x)) data[(top - d) * w + x] = 0;
    const L = staffLines({ w, h, data }, [0, top - 4, w, top + 4 * d + 4], d);
    for (let x = d; x < w; x += 3 * d) expect(Math.abs(L.bottomAt(x) - (top + 4 * d + 0.5))).toBeLessThan(d / 4);
  });
  it('uses the known spacing when a tilted staff makes its box too tall', () => {
    // box 3x the staff height: box/4 = 27 px guesses wrong, the hint (12) finds the lines
    const w = 1200, h = 160, d = 12;
    const data = new Uint8Array(w * h).fill(255);
    for (let x = 0; x < w; x++) for (let k = 0; k < 5; k++) data[Math.round(60 + k * d + 0.03 * (x - 600)) * w + x] = 0;
    const L = staffLines({ w, h, data }, [0, 26, w, 134], d);
    for (const x of [100, 600, 1100]) expect(Math.abs(L.bottomAt(x) - (60 + 4 * d + 0.03 * (x - 600)))).toBeLessThan(d / 4);
  });
  it('estimateSkew finds a rotation of synthetic staff lines and rotate undoes it', () => {
    const w = 600, h = 300;
    const data = new Uint8Array(w * h).fill(255);
    for (const y0 of [60, 160]) for (let k = 0; k < 5; k++) for (let x = 0; x < w; x++) data[(y0 + k * 8) * w + x] = 0;
    const img = { w, h, data };
    const r = rotate(img, 5); // cv2 convention
    const est = estimateSkew(r.img);
    expect(Math.abs(est - 5)).toBeLessThanOrEqual(0.3);
    const back = rotate(r.img, -est).img;
    const L = staffLines(back, [10, 55, back.w - 10, 100]);
    expect(Math.abs(L.spacingAt(back.w / 2) - 8)).toBeLessThan(0.4);
  });
});

describe('rhythm.repairBars', () => {
  // beats: whole 4, half 2, quarter 1, eighth .5, sixteenth .25. durProbs over NOTE_TYPES.
  const P = (whole: number, half: number, quarter: number, eighth = 0.01, sixteenth = 0.01) => [whole, half, quarter, eighth, sixteenth];
  const TS = { num: 4, den: 4 };
  it('changes the least certain note so the bar sums', () => {
    const notes = [10, 20, 30, 40].map((x, i) => ({ x, beats: i === 3 ? 2 : 1 }));
    const probs = [P(0, 0.05, 0.9), P(0, 0.05, 0.9), P(0, 0.05, 0.9), P(0, 0.6, 0.38)];
    expect(repairBars(notes, [], TS, probs)).toEqual([1, 1, 1, 1]);
  });
  it('leaves a bar that already sums alone', () => {
    const notes = [10, 20, 30].map((x, i) => ({ x, beats: i === 2 ? 2 : 1 }));
    const probs = [P(0, 0.05, 0.9), P(0, 0.05, 0.9), P(0, 0.6, 0.38)];
    expect(repairBars(notes, [], TS, probs)).toEqual([1, 1, 2]);
  });
  it('leaves a shorter first bar alone (pickup)', () => {
    const notes = [{ x: 10, beats: 1 }, { x: 60, beats: 2 }, { x: 70, beats: 2 }];
    const probs = [P(0, 0.4, 0.6), P(0, 0.9, 0.05), P(0, 0.9, 0.05)];
    expect(repairBars(notes, [50], TS, probs)).toEqual([1, 2, 2]);
  });
  it('repairs a middle bar that is too long and leaves the others', () => {
    const notes = [
      { x: 10, beats: 4 },
      { x: 60, beats: 2 }, { x: 70, beats: 2 }, { x: 80, beats: 1 }, // 5 beats
      { x: 110, beats: 4 },
    ];
    const probs = [P(0.9, 0, 0), P(0, 0.9, 0.05), P(0, 0.9, 0.05), P(0, 0.2, 0.7), P(0.9, 0, 0)];
    const out = repairBars(notes, [50, 100], TS, probs);
    expect(out.reduce((a, b) => a + b, 0)).toBe(12);
    expect(out[0]).toBe(4);
    expect(out[4]).toBe(4);
    expect(out[1]! + out[2]! + out[3]!).toBe(4);
  });
});

// Staff strips: the symbol detector's input. Twin of scan-train/strips.py (same rounding, floor/ceil, white border).
import { resizeArea, roundHalfEven, type Gray } from './image';

export const STRIP_SPACING = 12;
export const STRIP_H = 160;
export const STRIP_W = 1024;
export const TILE_OVERLAP = 128;
export const CROP_H = 64;
export const CROP_W = 48;
const HALF_W = 4 * STRIP_SPACING;
const HALF_H = 5 * STRIP_SPACING;

export type Box = [number, number, number, number]; // x0, y0, x1, y1
/** page (x, y) -> strip ((x - x0) * sx, (y - y0) * sy) */
export type StripTf = { sx: number; sy: number; x0: number; y0: number };

/** Staff line spacing in px from the row-darkness autocorrelation inside a staff box. 0 if the box is too small. */
export function estimateSpacing(img: Gray, box: Box): number {
  const [x0, y0, x1, y1] = box;
  const h = y1 - y0;
  const cx0 = Math.trunc(x0 + 0.25 * (x1 - x0));
  const cx1 = Math.trunc(x1 - 0.25 * (x1 - x0));
  const ry0 = Math.trunc(Math.max(0, y0 - 0.1 * h));
  const ry1 = Math.trunc(Math.min(img.h, y1 + 0.1 * h));
  const c0 = Math.max(0, cx0);
  const c1 = Math.min(img.w, Math.max(cx0 + 1, cx1));
  const n = Math.max(0, ry1 - ry0);
  if (n === 0 || c1 <= c0) return 0;
  const prof = new Float64Array(n);
  let mean = 0;
  for (let r = 0; r < n; r++) {
    let s = 0;
    for (let c = c0; c < c1; c++) s += img.data[(ry0 + r) * img.w + c]!;
    prof[r] = 255 - s / (c1 - c0);
    mean += prof[r]!;
  }
  mean /= n;
  for (let r = 0; r < n; r++) prof[r] = prof[r]! - mean;
  const lo = 3;
  const hi = Math.max(4, Math.trunc(h / 3));
  const len = Math.min(hi + 2, n - 1);
  const ac: number[] = [];
  for (let k = 0; k < len; k++) {
    let s = 0;
    for (let i = 0; i < n - k; i++) s += prof[i]! * prof[i + k]!;
    ac.push(s / (n - k));
  }
  if (ac.length <= lo) return 0;
  let k = lo;
  for (let i = lo; i <= Math.min(hi, ac.length - 1); i++) if (ac[i]! > ac[k]!) k = i;
  if (k >= 1 && k < ac.length - 1) {
    const a = ac[k - 1]!, b = ac[k]!, c = ac[k + 1]!;
    const den = a - 2 * b + c;
    if (den < 0) return k + (0.5 * (a - c)) / den;
  }
  return k;
}

/** Cut the staff out with a white border, scale so the spacing is STRIP_SPACING, STRIP_H tall. */
export function staffStrip(img: Gray, box: Box, spacing: number): { strip: Gray; tf: StripTf } {
  const s = STRIP_SPACING / spacing;
  const x0 = Math.floor(box[0] - spacing);
  const x1 = Math.ceil(box[2] + spacing);
  const ch = roundHalfEven(STRIP_H / s);
  const yc = (box[1] + box[3]) / 2;
  const y0 = roundHalfEven(yc - ch / 2);
  const cw = x1 - x0;
  const crop = new Uint8Array(cw * ch).fill(255);
  const sx0 = Math.max(0, x0), sy0 = Math.max(0, y0), sx1 = Math.min(img.w, x1), sy1 = Math.min(img.h, y0 + ch);
  if (sx1 > sx0 && sy1 > sy0) {
    for (let y = sy0; y < sy1; y++) {
      const from = y * img.w + sx0;
      crop.set(img.data.subarray(from, from + (sx1 - sx0)), (y - y0) * cw + (sx0 - x0));
    }
  }
  const outW = Math.max(1, roundHalfEven(cw * s));
  const strip = resizeArea({ w: cw, h: ch, data: crop }, outW, STRIP_H);
  return { strip, tf: { sx: outW / cw, sy: STRIP_H / ch, x0, y0 } };
}

export function toStrip(tf: StripTf, x: number, y: number): [number, number] {
  return [(x - tf.x0) * tf.sx, (y - tf.y0) * tf.sy];
}

export function fromStrip(tf: StripTf, u: number, v: number): [number, number] {
  return [u / tf.sx + tf.x0, v / tf.sy + tf.y0];
}

/** Start columns of STRIP_W windows covering [0, width) with TILE_OVERLAP overlap. */
export function tiles(width: number): number[] {
  if (width <= STRIP_W) return [0];
  const step = STRIP_W - TILE_OVERLAP;
  const starts = new Set<number>();
  for (let x = 0; x < width - STRIP_W; x += step) starts.add(x);
  starts.add(width - STRIP_W);
  return [...starts].sort((a, b) => a - b);
}

/** Note-type classifier crop around a head at strip (u, v): 4 spacings left/right, 5 up/down, resized to 64x48. */
export function cropHead(strip: Gray, u: number, v: number): Gray {
  const x0 = roundHalfEven(u) - HALF_W;
  const y0 = roundHalfEven(v) - HALF_H;
  const w = 2 * HALF_W;
  const h = 2 * HALF_H;
  const out = new Uint8Array(w * h).fill(255);
  const sx0 = Math.max(0, x0), sy0 = Math.max(0, y0), sx1 = Math.min(strip.w, x0 + w), sy1 = Math.min(strip.h, y0 + h);
  if (sx1 > sx0 && sy1 > sy0) {
    for (let y = sy0; y < sy1; y++) {
      const from = y * strip.w + sx0;
      out.set(strip.data.subarray(from, from + (sx1 - sx0)), (y - y0) * w + (sx0 - x0));
    }
  }
  return resizeArea({ w, h, data: out }, CROP_W, CROP_H);
}

/** Note-type network input: (255 - px) / 255, ink positive, shape [1, 1, 64, 48]. */
export function cropToInput(crop: Gray): Float32Array {
  const out = new Float32Array(crop.data.length);
  for (let i = 0; i < out.length; i++) out[i] = (255 - crop.data[i]!) / 255;
  return out;
}

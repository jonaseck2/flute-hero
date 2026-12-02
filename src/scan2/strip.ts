// Staff strips: the symbol detector's input. Twin of scan-train/strips.py (same rounding, floor/ceil, white border).
import { adaptiveDark } from './deskew';
import { resizeArea, roundHalfEven, type Gray } from './image';
import { staffLines } from './pitch';

export const STRIP_SPACING = 12;
export const STRIP_H = 160;
export const STRIP_W = 1024;
export const TILE_OVERLAP = 128;
export const CROP_H = 64;
export const CROP_W = 48;
const HALF_W = 4 * STRIP_SPACING;
const HALF_H = 5 * STRIP_SPACING;

export type Box = [number, number, number, number]; // x0, y0, x1, y1
/** page (x, y) -> strip ((x - x0) * sx, (y - y0 - shift(x)) * sy); shift: per-column offset of a followed staff */
export type StripTf = { sx: number; sy: number; x0: number; y0: number; shift?: (x: number) => number };

/**
 * Staff line spacing in px: the most common distance between consecutive dark runs in a column (run-length
 * method). Twin of strips.estimate_spacing: same region, every second column, adaptive threshold (31, 15),
 * search 4 .. min(60, max(8, box height / 2)), mode then mean of distances within 1 of it. 0 = no evidence.
 */
export function estimateSpacing(img: Gray, box: Box): number {
  const [x0, y0, x1, y1] = box;
  const h = y1 - y0;
  const lo = 4, hi = Math.min(60, Math.max(8, h / 2));
  const ry0 = Math.trunc(Math.max(0, y0 - 0.15 * h));
  const ry1 = Math.trunc(Math.min(img.h, y1 + 0.15 * h));
  const cx0 = Math.trunc(Math.max(0, x0 + 0.1 * (x1 - x0)));
  const cx1 = Math.trunc(Math.min(img.w, x1 - 0.1 * (x1 - x0)));
  if (ry1 - ry0 < 8 || cx1 - cx0 < 4) return 0;
  const rh = ry1 - ry0, rw = Math.ceil((cx1 - cx0) / 2);
  const reg = new Uint8Array(rw * rh);
  for (let r = 0; r < rh; r++) for (let c = 0; c < rw; c++) reg[r * rw + c] = img.data[(ry0 + r) * img.w + cx0 + 2 * c]!;
  const dark = adaptiveDark({ w: rw, h: rh, data: reg });
  const counts = new Array<number>(Math.floor(hi) + 2).fill(0);
  const dist: number[] = [];
  for (let c = 0; c < rw; c++) {
    let prevStart = -1, prev = 0;
    for (let r = 0; r < rh; r++) {
      const v = dark[r * rw + c]! ? 1 : 0;
      if (v && !prev) {
        if (prevStart >= 0) {
          const d = r - prevStart;
          if (d >= lo && d <= hi) { dist.push(d); counts[d]!++; }
        }
        prevStart = r;
      }
      prev = v;
    }
  }
  if (dist.length < 5) return 0;
  let m = 0;
  for (let i = 1; i < counts.length; i++) if (counts[i]! > counts[m]!) m = i;
  let s = 0, n = 0;
  for (const d of dist) if (Math.abs(d - m) <= 1) { s += d; n++; }
  return s / n;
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

/**
 * A strip that follows the staff: the staff's centre line is tracked on the page (staffLines, Viterbi over
 * bands) and every column is cut around it, so a staff that still slopes or bends after deskew (perspective,
 * page curl) runs straight through the middle of the strip. An axis-aligned strip lost the right end of a
 * staff that rose by 2 spacings across a dev photo. lineBox: where the five lines are in the strip.
 */
export function followStrip(img: Gray, box: Box, spacing: number): { strip: Gray; tf: StripTf; lineBox: Box } {
  const lines = staffLines(img, box, spacing);
  const centre = (x: number) => lines.bottomAt(x) - 2 * lines.spacingAt(x);
  const s = STRIP_SPACING / spacing;
  const x0 = Math.floor(box[0] - spacing);
  const x1 = Math.ceil(box[2] + spacing);
  const ch = roundHalfEven(STRIP_H / s);
  const y0 = roundHalfEven(centre((box[0] + box[2]) / 2) - ch / 2);
  const cw = x1 - x0;
  const off = new Int32Array(cw);
  for (let c = 0; c < cw; c++) off[c] = roundHalfEven(centre(x0 + c) - ch / 2) - y0;
  const crop = new Uint8Array(cw * ch).fill(255);
  for (let c = 0; c < cw; c++) {
    const x = x0 + c;
    if (x < 0 || x >= img.w) continue;
    for (let r = 0; r < ch; r++) {
      const y = y0 + off[c]! + r;
      if (y >= 0 && y < img.h) crop[r * cw + c] = img.data[y * img.w + x]!;
    }
  }
  const outW = Math.max(1, roundHalfEven(cw * s));
  const strip = resizeArea({ w: cw, h: ch, data: crop }, outW, STRIP_H);
  const shift = (x: number) => off[Math.min(cw - 1, Math.max(0, Math.round(x) - x0))]!;
  const mid = STRIP_H / 2, half = 2 * STRIP_SPACING + STRIP_SPACING / 2;
  return { strip, tf: { sx: outW / cw, sy: STRIP_H / ch, x0, y0, shift }, lineBox: [0, mid - half, outW, mid + half] };
}

export function toStrip(tf: StripTf, x: number, y: number): [number, number] {
  return [(x - tf.x0) * tf.sx, (y - tf.y0 - (tf.shift?.(x) ?? 0)) * tf.sy];
}

export function fromStrip(tf: StripTf, u: number, v: number): [number, number] {
  const x = u / tf.sx + tf.x0;
  return [x, v / tf.sy + tf.y0 + (tf.shift?.(x) ?? 0)];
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

// Stage 0: straighten a photo so staff lines run horizontally. Twin of scan-train/deskew.py.
// Angle convention is cv2.getRotationMatrix2D: estimateSkew returns the angle the page was rotated by
// (positive = counter-clockwise on screen); deskew by rotating by its negative.
import { resizeArea, type Gray } from './image';

const MAX_DEG = 12;
const WORK_W = 1000;
const MAX_PTS = 80000;
const BLOCK = 31;
const C = 15;

/** cv2.adaptiveThreshold(MEAN_C, THRESH_BINARY_INV, 31, 15): 255 where src <= round(boxmean) - 15. Replicated borders. */
export function adaptiveDark(img: Gray): Uint8Array {
  const { w, h, data } = img;
  const r = (BLOCK - 1) / 2;
  const pw = w + 2 * r;
  const ph = h + 2 * r;
  const integ = new Float64Array((pw + 1) * (ph + 1));
  for (let y = 0; y < ph; y++) {
    const sy = Math.min(h - 1, Math.max(0, y - r));
    let row = 0;
    for (let x = 0; x < pw; x++) {
      row += data[sy * w + Math.min(w - 1, Math.max(0, x - r))]!;
      integ[(y + 1) * (pw + 1) + x + 1] = integ[y * (pw + 1) + x + 1]! + row;
    }
  }
  const out = new Uint8Array(w * h);
  const area = BLOCK * BLOCK;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = integ[y * (pw + 1) + x]!;
      const b = integ[y * (pw + 1) + x + BLOCK]!;
      const c = integ[(y + BLOCK) * (pw + 1) + x]!;
      const d = integ[(y + BLOCK) * (pw + 1) + x + BLOCK]!;
      const mean = Math.round((d - b - c + a) / area);
      out[y * w + x] = data[y * w + x]! - mean <= -C ? 255 : 0;
    }
  }
  return out;
}

function darkPoints(img: Gray): { xs: Float64Array; ys: Float64Array; h: number } {
  const s = Math.min(1, WORK_W / img.w);
  const small = s < 1 ? resizeArea(img, Math.round(img.w * s), Math.round(img.h * s)) : img;
  const dark = adaptiveDark(small);
  let n = 0;
  for (let i = 0; i < dark.length; i++) if (dark[i]) n++;
  // Python takes a seeded random subset above MAX_PTS; here an even stride (deterministic).
  const m = Math.min(n, MAX_PTS);
  const xs = new Float64Array(m);
  const ys = new Float64Array(m);
  let j = 0;
  let k = 0;
  for (let i = 0; i < dark.length; i++) {
    if (!dark[i]) continue;
    if (j < m && k === Math.floor((j * n) / m)) {
      xs[j] = (i % small.w) - small.w / 2;
      ys[j] = Math.floor(i / small.w);
      j++;
    }
    k++;
  }
  return { xs, ys, h: small.h };
}

function score(xs: Float64Array, ys: Float64Array, h: number, deg: number): number {
  const t = Math.tan((deg * Math.PI) / 180);
  const hist = new Float64Array(3 * h + 1);
  for (let i = 0; i < xs.length; i++) {
    const v = Math.round(ys[i]! + t * xs[i]!) + h;
    const idx = v < 0 ? 0 : v > 3 * h ? 3 * h : v;
    hist[idx] = hist[idx]! + 1;
  }
  let s = 0;
  for (let i = 0; i < hist.length; i++) s += hist[i]! * hist[i]!;
  return s;
}

/** Skew in degrees (cv2 rotation convention), coarse 0.5 deg search over +-12 deg then 0.05 deg. */
export function estimateSkew(img: Gray): number {
  const { xs, ys, h } = darkPoints(img);
  if (xs.length < 50) return 0;
  let best = -MAX_DEG;
  let bs = -1;
  for (let d = -MAX_DEG; d <= MAX_DEG + 1e-9; d += 0.5) {
    const sc = score(xs, ys, h, d);
    if (sc > bs) { bs = sc; best = d; }
  }
  const c0 = best;
  bs = -1;
  const n = Math.floor((1 + 1e-9) / 0.05) + 1;
  for (let i = 0; i < n; i++) {
    const d = c0 - 0.5 + i * 0.05;
    const sc = score(xs, ys, h, d);
    if (sc > bs) { bs = sc; best = d; }
  }
  return best;
}

/** [a, b, tx, c, d, ty]: x' = a x + b y + tx, y' = c x + d y + ty */
export type Affine = [number, number, number, number, number, number];

/** Rotate by deg (cv2 convention) onto a canvas that keeps every pixel. Bilinear; border = median of the border pixels. */
export function rotate(img: Gray, deg: number): { img: Gray; M: Affine } {
  const { w, h, data } = img;
  const rad = (deg * Math.PI) / 180;
  const al = Math.cos(rad);
  const be = Math.sin(rad);
  const cx = w / 2;
  const cy = h / 2;
  const M: Affine = [al, be, (1 - al) * cx - be * cy, -be, al, be * cx + (1 - al) * cy];
  const xsC = [0, w, w, 0].map((x, i) => M[0] * x + M[1] * [0, 0, h, h][i]! + M[2]);
  const ysC = [0, w, w, 0].map((x, i) => M[3] * x + M[4] * [0, 0, h, h][i]! + M[5]);
  const x0 = Math.min(...xsC), x1 = Math.max(...xsC), y0 = Math.min(...ysC), y1 = Math.max(...ysC);
  M[2] -= x0;
  M[5] -= y0;
  const ow = Math.ceil(x1 - x0);
  const oh = Math.ceil(y1 - y0);
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(data[x]!, data[(h - 1) * w + x]!);
  for (let y = 0; y < h; y++) edge.push(data[y * w]!, data[y * w + w - 1]!);
  edge.sort((a, b) => a - b);
  const mid = edge.length >> 1;
  const border = Math.trunc(edge.length % 2 ? edge[mid]! : (edge[mid - 1]! + edge[mid]!) / 2);
  // inverse map
  const det = M[0] * M[4] - M[1] * M[3];
  const ia = M[4] / det, ib = -M[1] / det, ic = -M[3] / det, id = M[0] / det;
  const itx = -(ia * M[2] + ib * M[5]);
  const ity = -(ic * M[2] + id * M[5]);
  const out = new Uint8Array(ow * oh);
  const px = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? border : data[y * w + x]!);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const sx = ia * x + ib * y + itx;
      const sy = ic * x + id * y + ity;
      const fx = Math.floor(sx), fy = Math.floor(sy);
      const ax = sx - fx, ay = sy - fy;
      const v =
        (px(fx, fy) * (1 - ax) + px(fx + 1, fy) * ax) * (1 - ay) +
        (px(fx, fy + 1) * (1 - ax) + px(fx + 1, fy + 1) * ax) * ay;
      out[y * ow + x] = Math.round(v);
    }
  }
  return { img: { w: ow, h: oh, data: out }, M };
}

/**
 * Pad a very wide image (a crop of one line) with paper colour: 5% of the width on each side, then top and
 * bottom until w/h <= maxRatio. Twin of deskew.pad_to_aspect: on tight one-line crops the staff detector found
 * a staff on 454 of 600 CPMS lines with top/bottom padding only, 598 of 600 with the side margins too.
 * Side margins only for line crops (w/h > LINE_RATIO): on a wide page (2842 x 1327) they shrink it further in the
 * 640 px detector input and a short second staff was missed.
 * Returns the image, the rows added on top and the columns added on the left.
 */
export const SIDE_MARGIN = 0.05, LINE_RATIO = 4;
export function padToAspect(img: Gray, maxRatio = 2): { img: Gray; top: number; left: number } {
  const { w, h, data } = img;
  if (Math.ceil(w / maxRatio) - h <= 0) return { img, top: 0, left: 0 };
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(data[x]!, data[(h - 1) * w + x]!);
  for (let y = 0; y < h; y++) edge.push(data[y * w]!, data[y * w + w - 1]!);
  edge.sort((a, b) => a - b);
  const mid = edge.length >> 1;
  const border = Math.trunc(edge.length % 2 ? edge[mid]! : (edge[mid - 1]! + edge[mid]!) / 2);
  const left = w > LINE_RATIO * h ? Math.trunc(SIDE_MARGIN * w) : 0;
  const w2 = w + 2 * left;
  const need = Math.max(0, Math.ceil(w2 / maxRatio) - h);
  const top = need >> 1;
  const out = new Uint8Array(w2 * (h + need)).fill(border);
  for (let y = 0; y < h; y++) out.set(data.subarray(y * w, (y + 1) * w), (top + y) * w2 + left);
  return { img: { w: w2, h: h + need, data: out }, top, left };
}

/** Upright image, the transform that was applied, and the estimated skew in degrees. */
export function deskew(img: Gray): { img: Gray; M: Affine; deg: number } {
  const deg = estimateSkew(img);
  const r = rotate(img, -deg);
  return { ...r, deg };
}

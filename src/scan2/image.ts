// Image primitives that match OpenCV, so TypeScript strips equal the Python ones the models trained on.
import type { Gray } from '../scan/omr';

export type { Gray };

/** Python's round(): halves go to the even neighbour. */
export function roundHalfEven(x: number): number {
  const f = Math.floor(x);
  const d = x - f;
  if (d < 0.5) return f;
  if (d > 0.5) return f + 1;
  return f % 2 === 0 ? f : f + 1;
}

const clampU8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** Per output index, the source indices and weights of cv2.INTER_AREA (fractional overlap / cell width). */
function areaTable(src: number, dst: number): { i0: Int32Array; w: Float64Array[] } {
  const scale = src / dst;
  const i0 = new Int32Array(dst);
  const w: Float64Array[] = [];
  for (let d = 0; d < dst; d++) {
    const a = d * scale;
    const b = Math.min(a + scale, src);
    const cell = Math.min(scale, src - a);
    const first = Math.floor(a);
    const last = Math.min(src, Math.ceil(b)) - 1;
    const ws = new Float64Array(last - first + 1);
    for (let i = first; i <= last; i++) ws[i - first] = (Math.min(i + 1, b) - Math.max(i, a)) / cell;
    i0[d] = first;
    w.push(ws);
  }
  return { i0, w };
}

/** cv2.resize(INTER_LINEAR): half-pixel centres, replicated borders. */
export function resizeLinear(img: Gray, outW: number, outH: number): Gray {
  const { w, h, data } = img;
  const sx = w / outW;
  const sy = h / outH;
  const out = new Uint8Array(outW * outH);
  const xi0 = new Int32Array(outW);
  const xi1 = new Int32Array(outW);
  const xf = new Float64Array(outW);
  for (let x = 0; x < outW; x++) {
    let f = (x + 0.5) * sx - 0.5;
    let i = Math.floor(f);
    f -= i;
    if (i < 0) { i = 0; f = 0; }
    if (i >= w - 1) { i = w - 1; f = 0; }
    xi0[x] = i;
    xi1[x] = Math.min(i + 1, w - 1);
    xf[x] = f;
  }
  for (let y = 0; y < outH; y++) {
    let f = (y + 0.5) * sy - 0.5;
    let j = Math.floor(f);
    f -= j;
    if (j < 0) { j = 0; f = 0; }
    if (j >= h - 1) { j = h - 1; f = 0; }
    const r0 = j * w;
    const r1 = Math.min(j + 1, h - 1) * w;
    for (let x = 0; x < outW; x++) {
      const a = data[r0 + xi0[x]!]! * (1 - xf[x]!) + data[r0 + xi1[x]!]! * xf[x]!;
      const b = data[r1 + xi0[x]!]! * (1 - xf[x]!) + data[r1 + xi1[x]!]! * xf[x]!;
      out[y * outW + x] = clampU8(a * (1 - f) + b * f);
    }
  }
  return { w: outW, h: outH, data: out };
}

/** cv2.resize(INTER_AREA). Downscaling averages exact source areas; upscaling falls back to bilinear, as OpenCV does. */
export function resizeArea(img: Gray, outW: number, outH: number): Gray {
  const { w, h, data } = img;
  if (outW > w || outH > h) return resizeLinear(img, outW, outH);
  if (outW === w && outH === h) return { w, h, data: data.slice() };
  const tx = areaTable(w, outW);
  const ty = areaTable(h, outH);
  // horizontal pass into float rows, then vertical
  const mid = new Float64Array(outW * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < outW; x++) {
      const ws = tx.w[x]!;
      const i0 = tx.i0[x]!;
      let s = 0;
      for (let k = 0; k < ws.length; k++) s += data[y * w + i0 + k]! * ws[k]!;
      mid[y * outW + x] = s;
    }
  }
  const out = new Uint8Array(outW * outH);
  for (let y = 0; y < outH; y++) {
    const ws = ty.w[y]!;
    const j0 = ty.i0[y]!;
    for (let x = 0; x < outW; x++) {
      let s = 0;
      for (let k = 0; k < ws.length; k++) s += mid[(j0 + k) * outW + x]! * ws[k]!;
      out[y * outW + x] = clampU8(s);
    }
  }
  return { w: outW, h: outH, data: out };
}

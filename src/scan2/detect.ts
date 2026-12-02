// YOLOX pre- and post-processing. The ONNX runtime is injected (Session), so this file has no model dependency.
import { resizeLinear, type Gray } from './image';

export interface Session {
  run(name: string, input: Float32Array, dims: number[]): Promise<Float32Array>;
  /** Square input side of a detector exported at a fixed size other than STAFF_IN (v2: Nano at 960). */
  side?: number;
}

export type Det = { x0: number; y0: number; x1: number; y1: number; cls: number; score: number };

export const PAD_VALUE = 114;

/**
 * YOLOX ValTransform (legacy=False): resize by r = min(inH/h, inW/w) with INTER_LINEAR, place top-left,
 * pad 114, raw 0-255, three identical channels, NCHW [1, 3, inH, inW]. Boxes from the model divide by r.
 */
export function letterbox(img: Gray, inH: number, inW: number): { data: Float32Array; r: number } {
  const r = Math.min(inH / img.h, inW / img.w);
  const nw = Math.trunc(img.w * r);
  const nh = Math.trunc(img.h * r);
  const rs = nw === img.w && nh === img.h ? img : resizeLinear(img, nw, nh);
  const plane = inH * inW;
  const data = new Float32Array(3 * plane).fill(PAD_VALUE);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) data[y * inW + x] = rs.data[y * nw + x]!;
  }
  data.copyWithin(plane, 0, plane);
  data.copyWithin(2 * plane, 0, plane);
  return { data, r };
}

function iou(a: Det, b: Det): number {
  const iw = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const ih = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  if (iw <= 0 || ih <= 0) return 0;
  const inter = iw * ih;
  return inter / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - inter);
}

/**
 * Decode YOLOX output exported with --decode_in_inference: rows of [cx, cy, w, h, obj, cls_0..cls_{C-1}] in
 * letterboxed-input pixels. score = obj x best class; boxes / r; class-aware NMS. Sorted by score, best first.
 */
export function decode(out: Float32Array, rows: number, numClasses: number, r: number, conf: number, iouThr: number): Det[] {
  const stride = 5 + numClasses;
  const cand: Det[] = [];
  for (let i = 0; i < rows; i++) {
    const o = i * stride;
    let best = 0;
    let bc = 0;
    for (let c = 0; c < numClasses; c++) {
      const v = out[o + 5 + c]!;
      if (v > best) { best = v; bc = c; }
    }
    const score = out[o + 4]! * best;
    if (score < conf) continue;
    const cx = out[o]!, cy = out[o + 1]!, w = out[o + 2]!, h = out[o + 3]!;
    cand.push({ x0: (cx - w / 2) / r, y0: (cy - h / 2) / r, x1: (cx + w / 2) / r, y1: (cy + h / 2) / r, cls: bc, score });
  }
  cand.sort((a, b) => b.score - a.score);
  const kept: Det[] = [];
  for (const d of cand) {
    if (!kept.some((k) => k.cls === d.cls && iou(k, d) > iouThr)) kept.push(d);
  }
  return kept;
}

// Sheet-scan spike: a classical optical music recognition pipeline for printed, monophonic,
// treble-clef recorder sheets photographed with a phone. Pure TypeScript, no dependencies:
// the browser feeds it canvas pixels, the spike harness feeds it decoded photos.
// Throwaway spike code (2026-12-01). See docs/research/2026-12-01-sheet-scan-spike.md.

export type Gray = { w: number; h: number; data: Uint8Array };
export type Crop = { x0: number; y0: number; x1: number; y1: number }; // fractions of the image
export type ScanOptions = { crop?: Crop; voicesPerSystem?: number; /** staff detector input side (scan2); default STAFF_IN */ staffIn?: number };

export type ScanNote = {
  midi: number;
  beats: number;
  staff: number;
  x: number; // image pixel, notehead centre
  y: number;
  /** 0..1: how close the notehead centre sits to a line or space. */
  pitchConf: number;
  /** 0..1: how clear the stem/beam/hollow/dot evidence was. */
  durConf: number;
  /** Most likely other pitches, best first. */
  pitchAlts: number[];
  /** Most likely other lengths in beats, best first. */
  durAlts: number[];
};

export type Staff = {
  /** Sample points along the staff: x, y of the top line, line spacing. */
  pts: { x: number; y: number; d: number }[];
  x0: number;
  x1: number;
};

export type ScanResult = {
  notes: ScanNote[];
  staves: Staff[];
  used: number[]; // indices of staves read as the melody
  barlines: number;
  keySig: number;
};

const LETTER_SEMI = [4, 5, 7, 9, 11, 0, 2]; // E F G A B C D, staff position 0 = E4
const SHARP_ORDER = [5, 0, 7, 2, 9, 4, 11]; // F C G D A E B
const FLAT_ORDER = [11, 4, 9, 2, 7, 0, 5];

/** Treble-clef staff position (0 = bottom line E4) to MIDI, with the key signature applied. */
export function posToMidi(pos: number, keySig: number): number {
  const oct = Math.floor(pos / 7);
  const idx = ((pos % 7) + 7) % 7;
  let midi = 64 + oct * 12 + LETTER_SEMI[idx]! - 4;
  if (idx >= 5) midi += 12; // C, D wrap into the next octave above E
  const pc = midi % 12;
  if (keySig > 0 && SHARP_ORDER.slice(0, keySig).includes(pc)) midi += 1;
  if (keySig < 0 && FLAT_ORDER.slice(0, -keySig).includes(pc)) midi -= 1;
  return midi;
}

// ---------- integral image and binarisation ----------

export class Integral {
  readonly s: Float64Array;
  constructor(readonly g: Gray) {
    const { w, h, data } = g;
    this.s = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += data[y * w + x]!;
        this.s[(y + 1) * (w + 1) + x + 1] = this.s[y * (w + 1) + x + 1]! + row;
      }
    }
  }
  mean(x: number, y: number, r: number): number {
    const { w, h } = this.g;
    const xa = Math.max(0, x - r), xb = Math.min(w, x + r + 1), ya = Math.max(0, y - r), yb = Math.min(h, y + r + 1);
    const W = w + 1;
    const sum = this.s[yb * W + xb]! - this.s[ya * W + xb]! - this.s[yb * W + xa]! + this.s[ya * W + xa]!;
    return sum / ((xb - xa) * (yb - ya));
  }
}

const env = (k: string, d: number): number => { const v = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[k]; return v ? Number(v) : d; };
const K = env('OMR_K', 0.1);
const KS = env('OMR_KS', 0.15);
const PEAK = env('OMR_PEAK', 6);
const RIDGE = env('OMR_RIDGE', 4);

export function binarize(g: Gray, I: Integral, r: number, k: number): Uint8Array {
  const out = new Uint8Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    const v = g.data[y * g.w + x]!;
    if (v < I.mean(x, y, r) * (1 - k)) out[y * g.w + x] = 1;
  }
  return out;
}

export function cropGray(g: Gray, c: Crop): { img: Gray; ox: number; oy: number } {
  const x0 = Math.round(c.x0 * g.w), x1 = Math.round(c.x1 * g.w), y0 = Math.round(c.y0 * g.h), y1 = Math.round(c.y1 * g.h);
  const w = x1 - x0, h = y1 - y0;
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) data.set(g.data.subarray((y + y0) * g.w + x0, (y + y0) * g.w + x1), y * w);
  return { img: { w, h, data }, ox: x0, oy: y0 };
}

// ---------- staff detection ----------

type Cand = { xc: number; y: number; d: number; slope: number };

export function stripCandidates(gray: Uint8Array, w: number, h: number, x0: number, sw: number): Cand[] {
  const xc = x0 + sw / 2;
  // darkness profile along sheared rows; high-pass so only thin dark lines remain
  const R = 5;
  let best: { score: number; slope: number; q: Float64Array } | null = null;
  for (let si = -12; si <= 12; si++) {
    const slope = si * 0.02;
    const p = new Float64Array(h);
    for (let x = x0; x < x0 + sw; x++) {
      const off = Math.round(slope * (x - xc));
      for (let y = Math.max(0, -off); y < Math.min(h, h - off); y++) p[y]! += 255 - gray[(y + off) * w + x]!;
    }
    const q = new Float64Array(h);
    let score = 0;
    for (let y = R; y < h - R; y++) {
      const base = Math.max(Math.min(p[y - R]!, p[y - R + 1]!, p[y - R + 2]!), Math.min(p[y + R]!, p[y + R - 1]!, p[y + R - 2]!));
      const v = Math.max(0, p[y]! - base);
      q[y] = v;
      score += v * v;
    }
    if (!best || score > best.score) best = { score, slope, q };
  }
  const { q, slope } = best!;
  const peaks: number[] = [];
  const thr = sw * PEAK;
  for (let y = 2; y < h - 2; y++) {
    const v = q[y]!;
    if (v < thr || v < q[y - 1]! || v < q[y + 1]! || v < q[y - 2]! || v < q[y + 2]!) continue;
    if (v === q[y - 1]) continue;
    const a = q[y - 1]!, c = q[y + 1]!;
    const den = a - 2 * v + c;
    peaks.push(y + (den < 0 ? (0.5 * (a - c)) / den : 0));
  }
  if (env('OMR_DBG', 0) === 2) console.log('strip', x0, 'slope', slope, peaks.map((y) => `${Math.round(y)}:${Math.round(q[Math.round(y)]! / sw)}`).join(' '));
  const used = new Set<number>();
  const out: Cand[] = [];
  for (let i = 0; i < peaks.length; i++) {
    if (used.has(i)) continue;
    for (let j = i + 1; j < peaks.length; j++) {
      let g = peaks[j]! - peaks[i]!;
      if (g < 5) continue;
      if (g > 80) break;
      const tol = Math.max(2, 0.2 * g);
      const idx = [i, j];
      let last = peaks[j]!, misses = 0, lastK = 1, lastHit = peaks[j]!;
      for (let k = 2; k <= 4; k++) {
        const want = last + g;
        let hit = -1, err = tol;
        for (let m = j + 1; m < peaks.length; m++) {
          const e = Math.abs(peaks[m]! - want);
          if (e <= err && !used.has(m)) { hit = m; err = e; }
        }
        if (hit < 0) { misses++; last = want; continue; }
        idx.push(hit);
        last = peaks[hit]!; lastHit = last; lastK = k;
        g = (last - peaks[i]!) / k;
      }
      if (misses <= 1 && lastK >= 3) {
        idx.forEach((q) => used.add(q));
        const d = (lastHit - peaks[i]!) / lastK;
        out.push({ xc, y: peaks[i]!, d, slope });
        break;
      }
    }
  }
  return out;
}

function detectStaves(bin: Uint8Array, gray: Uint8Array, w: number, h: number): Staff[] {
  const sw = 60;
  const strips: Cand[][] = [];
  for (let x0 = 0; x0 + sw <= w; x0 += sw) strips.push(stripCandidates(gray, w, h, x0, sw));
  type Track = { c: Cand[]; lastStrip: number };
  const tracks: Track[] = [];
  strips.forEach((cands, si) => {
    for (const c of cands) {
      let bestT: Track | null = null, bestErr = Infinity;
      for (const t of tracks) {
        if (si - t.lastStrip > 4 || si === t.lastStrip) continue;
        const l = t.c[t.c.length - 1]!;
        const pred = l.y + ((l.slope + c.slope) / 2) * (c.xc - l.xc);
        const err = Math.abs(pred - c.y);
        if (err < 0.7 * l.d && Math.abs(c.d - l.d) < 0.25 * l.d && err < bestErr) { bestErr = err; bestT = t; }
      }
      if (bestT) { bestT.c.push(c); bestT.lastStrip = si; } else tracks.push({ c: [c], lastStrip: si });
    }
  });
  const minLen = Math.max(4, Math.floor(strips.length * 0.2));
  let staves: Staff[] = tracks.filter((t) => t.c.length >= minLen).map((t) => {
    const ds = t.c.map((c) => c.d).sort((a, b) => a - b);
    const dMed = ds[ds.length >> 1]!;
    const pts = t.c.filter((c) => Math.abs(c.d - dMed) < 0.15 * dMed).map((c) => ({ x: c.xc, y: c.y, d: c.d }));
    return { pts, x0: pts[0]!.x - sw / 2, x1: pts[pts.length - 1]!.x + sw / 2 };
  }).filter((s) => s.pts.length >= minLen);
  // extend each staff left and right while at least 3 of 5 lines stay dark
  for (const s of staves) {
    const lineHits = (x: number): number => {
      const { y, d } = staffAt(s, x);
      let n = 0;
      for (let k = 0; k < 5; k++) {
        const yy = Math.round(y + k * d);
        const ym = Math.round(y + (k + 0.5) * d);
        if (yy < 1 || ym >= h || yy >= h - 1) continue;
        const line = Math.min(gray[(yy - 1) * w + x]!, gray[yy * w + x]!, gray[(yy + 1) * w + x]!);
        if (gray[ym * w + x]! - line > 10 || bin[yy * w + x]) n++;
      }
      return n;
    };
    const walk = (from: number, step: number): number => {
      let x = from, gap = 0, last = from;
      const d = s.pts[0]!.d;
      while (x >= 0 && x < w) {
        if (lineHits(x) >= 3) { last = x; gap = 0; } else if (++gap > d * 1.2) break;
        x += step;
      }
      return last;
    };
    s.x0 = walk(Math.max(0, Math.round(s.x0)), -1);
    s.x1 = walk(Math.min(w - 1, Math.round(s.x1)), 1);
  }
  // drop overlapping duplicates, keep the longer
  staves.sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0));
  const kept: Staff[] = [];
  for (const s of staves) {
    const mid = (s.x0 + s.x1) / 2;
    const clash = kept.some((k) => {
      if (mid < k.x0 || mid > k.x1) return false;
      const a = staffAt(k, mid), b = staffAt(s, mid);
      return Math.abs(a.y - b.y) < 4 * a.d;
    });
    if (!clash) kept.push(s);
  }
  return kept.sort((a, b) => staffAt(a, (a.x0 + a.x1) / 2).y - staffAt(b, (b.x0 + b.x1) / 2).y);
}

function staffAt(s: Staff, x: number): { y: number; d: number } {
  const p = s.pts;
  if (p.length === 1) return { y: p[0]!.y, d: p[0]!.d };
  let i = 0;
  while (i < p.length - 2 && p[i + 1]!.x < x) i++;
  const a = p[i]!, b = p[i + 1]!;
  const t = (x - a.x) / (b.x - a.x);
  return { y: a.y + t * (b.y - a.y), d: a.d + t * (b.d - a.d) };
}

// ---------- per staff: rectify, then read symbols ----------

const D = 20; // rectified line spacing in pixels
const TOP = 5 * D; // rows above the top line
const RH = 15 * D; // rectified height: 5D above, staff 4D, 6D below

type Rect = { w: number; bin: Uint8Array; ridge: Uint8Array; xs: Float64Array; ys: Float64Array[]; dAt: Float64Array };

function rectify(g: Gray, I: Integral, s: Staff): Rect {
  const cols: number[] = [];
  for (let x = s.x0; x < s.x1;) { cols.push(x); x += staffAt(s, x).d / D; }
  const w = cols.length;
  const bin = new Uint8Array(w * RH);
  const G = new Float32Array(w * RH).fill(255);
  const xs = new Float64Array(cols);
  const dAt = new Float64Array(w);
  const ys: Float64Array[] = [];
  for (let u = 0; u < w; u++) {
    const x = cols[u]!;
    const { y, d } = staffAt(s, x);
    dAt[u] = d;
    const r = Math.max(12, Math.round(2.5 * d));
    const yc = new Float64Array(RH);
    for (let v = 0; v < RH; v++) {
      const sy = y + ((v - TOP) * d) / D;
      yc[v] = sy;
      const xi = Math.floor(x), yi = Math.floor(sy);
      if (xi < 0 || yi < 0 || xi >= g.w - 1 || yi >= g.h - 1) continue;
      const fx = x - xi, fy = sy - yi;
      const o = yi * g.w + xi;
      const val = (g.data[o]! * (1 - fx) + g.data[o + 1]! * fx) * (1 - fy) + (g.data[o + g.w]! * (1 - fx) + g.data[o + g.w + 1]! * fx) * fy;
      G[v * w + u] = val;
      if (val < I.mean(xi, yi, r) * (1 - K)) bin[v * w + u] = 1;
    }
    ys.push(yc);
  }
  // thin vertical dark ridges (stems) that binarisation loses on blurred photos
  const ridge = new Uint8Array(w * RH);
  const o = Math.round(0.3 * D);
  for (let v = 0; v < RH; v++) for (let u = o; u < w - o; u++) {
    const i = v * w + u;
    if (Math.min(G[i - o]!, G[i + o]!) - G[i]! > RIDGE) ridge[i] = 1;
  }
  return { w, bin, ridge, xs, ys, dAt };
}

function removeLines(R: Rect): Uint8Array {
  const { w, bin } = R;
  const b = bin.slice();
  // line thickness: median vertical run through the five line rows
  const runs: number[] = [];
  for (let k = 0; k < 5; k++) {
    const row = TOP + k * D;
    for (let u = 0; u < w; u += 3) {
      if (!bin[row * w + u]) continue;
      let a = row, z = row;
      while (a > 0 && bin[(a - 1) * w + u]) a--;
      while (z < RH - 1 && bin[(z + 1) * w + u]) z++;
      runs.push(z - a + 1);
    }
  }
  runs.sort((a, b2) => a - b2);
  const t = runs.length ? runs[runs.length >> 1]! : 3;
  const maxRun = Math.min(Math.round(0.35 * D), Math.max(Math.ceil(t * 1.8), Math.round(0.25 * D)));
  for (let k = -3; k <= 7; k++) {
    const row = TOP + k * D;
    if (row < 1 || row >= RH - 1) continue;
    for (let u = 0; u < w; u++) {
      for (let dv = -3; dv <= 3; dv++) {
        const r0 = row + dv;
        if (!b[r0 * w + u]) continue;
        let a = r0, z = r0;
        while (a > 0 && bin[(a - 1) * w + u]) a--;
        while (z < RH - 1 && bin[(z + 1) * w + u]) z++;
        if (z - a + 1 <= maxRun) for (let v = a; v <= z; v++) b[v * w + u] = 0;
        break;
      }
    }
  }
  return b;
}

type Comp = { x0: number; x1: number; y0: number; y1: number; n: number; sx: number; sy: number; touchesBorder: boolean };

function components(mask: Uint8Array, w: number, h: number, want: 0 | 1, conn8: boolean): { comps: Comp[]; label: Int32Array } {
  const label = new Int32Array(w * h).fill(-1);
  const comps: Comp[] = [];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (mask[i] !== want || label[i] !== -1) continue;
    const id = comps.length;
    const c: Comp = { x0: w, x1: -1, y0: h, y1: -1, n: 0, sx: 0, sy: 0, touchesBorder: false };
    label[i] = id; stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w, y = (p - x) / w;
      c.n++; c.sx += x; c.sy += y;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) c.touchesBorder = true;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        if (!conn8 && dx && dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (mask[q] === want && label[q] === -1) { label[q] = id; stack.push(q); }
      }
    }
    comps.push(c);
  }
  return { comps, label };
}

/** Chamfer 3-4 distance from each foreground pixel to the background. */
function distance(mask: Uint8Array, w: number, h: number): Uint16Array {
  const d = new Uint16Array(w * h);
  const INF = 60000;
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? INF : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!d[i]) continue;
    let m = d[i]!;
    if (x > 0) m = Math.min(m, d[i - 1]! + 3); else m = Math.min(m, 3);
    if (y > 0) {
      m = Math.min(m, d[i - w]! + 3);
      if (x > 0) m = Math.min(m, d[i - w - 1]! + 4);
      if (x < w - 1) m = Math.min(m, d[i - w + 1]! + 4);
    } else m = Math.min(m, 3);
    d[i] = m;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (!d[i]) continue;
    let m = d[i]!;
    if (x < w - 1) m = Math.min(m, d[i + 1]! + 3); else m = Math.min(m, 3);
    if (y < h - 1) {
      m = Math.min(m, d[i + w]! + 3);
      if (x < w - 1) m = Math.min(m, d[i + w + 1]! + 4);
      if (x > 0) m = Math.min(m, d[i + w - 1]! + 4);
    } else m = Math.min(m, 3);
    d[i] = m;
  }
  return d;
}

type Head = { u: number; v: number; hollow: boolean; x0: number; x1: number; y0: number; y1: number };

function findHeads(b: Uint8Array, w: number): { heads: Head[]; filled: Uint8Array } {
  // fill small enclosed holes (hollow noteheads)
  const { comps: bg, label } = components(b, w, RH, 0, false);
  const filled = b.slice();
  const holeMask = new Uint8Array(w * RH);
  bg.forEach((c, id) => {
    if (c.touchesBorder) return;
    const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1;
    if (c.n < 0.06 * D * D || c.n > 0.7 * D * D || bw > 1.4 * D || bh > 1.0 * D) return;
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) {
      const i = y * w + x;
      if (label[i] === id) { filled[i] = 1; holeMask[i] = 1; }
    }
  });
  const dist = distance(filled, w, RH);
  const r = 0.3 * D;
  const er = new Uint8Array(w * RH);
  for (let i = 0; i < w * RH; i++) if (dist[i]! >= 3 * r) er[i] = 1;
  const { comps, label: el } = components(er, w, RH, 1, true);
  const heads: Head[] = [];
  comps.forEach((c, id) => {
    const bw = c.x1 - c.x0 + 1 + 2 * r, bh = c.y1 - c.y0 + 1 + 2 * r;
    if (bw < 0.9 * D || bw > 2.2 * D || bh < 0.7 * D || bh > 1.7 * D) return;
    const v = c.sy / c.n, u = c.sx / c.n;
    if (v < TOP - 4 * D || v > TOP + 8 * D) return;
    // hollow if the filled hole lies under the eroded core
    let hole = 0;
    for (let y = c.y0; y <= c.y1; y++) for (let x = c.x0; x <= c.x1; x++) if (el[y * w + x] === id && holeMask[y * w + x]) hole++;
    heads.push({ u, v, hollow: hole > 0.15 * c.n, x0: c.x0 - r, x1: c.x1 + r, y0: c.y0 - r, y1: c.y1 + r });
  });
  heads.sort((a, b2) => a.u - b2.u);
  return { heads, filled };
}

function vrun(b: Uint8Array, w: number, u: number, from: number, dir: 1 | -1): number {
  // longest dark run starting within 0.5D of `from`, walking in dir
  let best = 0;
  const ui = Math.round(u);
  if (ui < 0 || ui >= w) return 0;
  for (let s = 0; s <= 0.5 * D; s++) {
    let v = Math.round(from + dir * s);
    if (v < 0 || v >= RH || !b[v * w + ui]) continue;
    let n = 0;
    let gap = 0;
    while (v >= 0 && v < RH) {
      const dark = b[v * w + ui] || (ui > 0 && b[v * w + ui - 1]) || (ui < w - 1 && b[v * w + ui + 1]);
      if (dark) { n += gap + 1; gap = 0; } else if (++gap > 4) break;
      v += dir;
    }
    best = Math.max(best, n + s);
    break;
  }
  return best;
}

function countThick(b: Uint8Array, w: number, u: number, va: number, vb: number): number {
  const ui = Math.round(u);
  if (ui < 0 || ui >= w) return 0;
  let n = 0, run = 0;
  for (let v = Math.max(0, Math.min(va, vb)); v <= Math.min(RH - 1, Math.max(va, vb)); v++) {
    if (b[v * w + ui]) run++;
    else { if (run >= 0.25 * D) n++; run = 0; }
  }
  if (run >= 0.25 * D) n++;
  return n;
}

type Read = { weak: boolean; pos: number; posF: number; beats: number; durConf: number; durAlts: number[]; u: number; v: number };

function readStaff(b: Uint8Array, w: number, ridge: Uint8Array): { reads: Read[]; barlines: number; key: number } {
  const { heads } = findHeads(b, w);
  const sm = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) sm[i] = b[i]! | ridge[i]!;
  const { comps, label } = components(b, w, RH, 1, true);
  const clef = comps.filter((c) => c.x0 < 5 * D && c.y1 - c.y0 > 4.5 * D).sort((p, q) => p.x0 - q.x0)[0];
  const clefEnd = clef ? clef.x1 : 2.5 * D;
  // bar lines: thin components spanning the staff top to bottom
  const bars = comps.filter((c) => c.x1 - c.x0 + 1 <= 0.5 * D && Math.abs(c.y0 - TOP) <= 0.5 * D && Math.abs(c.y1 - (TOP + 4 * D)) <= 0.5 * D && c.x0 > 3 * D)
    .map((c) => (c.x0 + c.x1) / 2).sort((a, b2) => a - b2);
  let barlines = 0;
  for (let i = 0; i < bars.length; i++) if (i === 0 || bars[i]! - bars[i - 1]! > 1.2 * D) barlines++;
  const dots = comps.filter((c) => {
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    return cw >= 0.2 * D && cw <= 0.7 * D && ch >= 0.2 * D && ch <= 0.7 * D && Math.abs(cw - ch) <= 0.3 * D && c.n >= 0.5 * cw * ch;
  });
  let reads: Read[] = [];
  for (const hd of heads) {
    if (hd.u < clefEnd + 0.3 * D) continue; // clef zone
    const posF = (TOP + 4 * D - hd.v) / (D / 2);
    // stem: up from the right edge, or down from the left edge
    let upLen = 0, upU = hd.x1;
    for (let du = -0.35 * D; du <= 0.2 * D; du += 1) { const l = vrun(sm, w, hd.x1 + du, hd.v, -1); if (l > upLen) { upLen = l; upU = hd.x1 + du; } }
    let dnLen = 0, dnU = hd.x0;
    for (let du = -0.2 * D; du <= 0.35 * D; du += 1) { const l = vrun(sm, w, hd.x0 + du, hd.v, 1); if (l > dnLen) { dnLen = l; dnU = hd.x0 + du; } }
    const up = upLen >= dnLen;
    const stemLen = up ? upLen : dnLen;
    const stemU = up ? upU : dnU;
    const hasStem = stemLen >= 2.3 * D;
    if (!hasStem) {
      const cc = comps[label[Math.round(hd.v) * w + Math.round(hd.u)]!];
      if (cc && cc.y1 - cc.y0 > (hd.hollow ? 1.7 : 2.5) * D) continue;
    }
    let beams = 0, beamConf = 1;
    if (hasStem) {
      const end = up ? hd.v - stemLen : hd.v + stemLen;
      const va = end, vb = up ? end + 2 * D : end - 2 * D;
      const l = countThick(b, w, stemU - 0.6 * D, va, vb), rr = countThick(b, w, stemU + 0.6 * D, va, vb);
      beams = Math.min(2, Math.max(l, rr));
      if (l !== rr && Math.min(l, rr) > 0) beamConf = 0.5;
    }
    let beats: number;
    let durConf = beamConf;
    if (hd.hollow) beats = hasStem ? 2 : 4;
    else if (!hasStem) { beats = 1; durConf = 0.3; } else beats = beams === 0 ? 1 : beams === 1 ? 0.5 : 0.25;
    const dot = dots.find((c) => {
      const cu = (c.x0 + c.x1) / 2, cv = (c.y0 + c.y1) / 2;
      return cu > hd.x1 && cu < hd.x1 + 1.3 * D && Math.abs(cv - (hd.v - 0.25 * D)) < 0.7 * D;
    });
    if (dot) beats *= 1.5;
    const lattice = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
    const li = lattice.indexOf(beats);
    const durAlts = [dot ? beats / 1.5 : beats * 1.5, lattice[li + 1], lattice[li - 1]].filter((x): x is number => x !== undefined && x !== beats);
    if (dot && durConf > 0.7) durConf = 0.7;
    reads.push({ weak: !hasStem && !hd.hollow, pos: Math.round(posF), posF, beats, durConf, durAlts: [...new Set(durAlts)].slice(0, 3), u: hd.u, v: hd.v });
  }
  // a filled head without a stem before the first real note is header material (time signature)
  const firstStrong = reads.find((r) => !r.weak)?.u ?? w;
  reads = reads.filter((r) => !r.weak || r.u > firstStrong);
  // key signature: accidental-sized components between the clef and the first note
  const firstU = reads.length ? reads[0]!.u - 0.8 * D : w;
  let key = 0;
  for (const c of comps) {
    const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1;
    if (c.x0 <= clefEnd || c.x1 > Math.min(firstU, clefEnd + 9 * D)) continue;
    if (ch < 1.6 * D || ch > 3.6 * D || cw < 0.4 * D || cw > 1.6 * D) continue;
    const lowerMass = c.sy / c.n > (c.y0 + c.y1) / 2 + 0.12 * ch;
    key += lowerMass ? -1 : 1;
  }
  return { reads, barlines, key };
}

/** Group staves into systems by the largest vertical gaps, return the top staff of each. */
function topOfSystems(staves: Staff[], n: number): number[] {
  if (n <= 1 || staves.length <= 1) return staves.map((_, i) => i);
  const systems = Math.max(1, Math.round(staves.length / n));
  const gaps = staves.slice(1).map((s, i) => {
    const a = staves[i]!, xm = (Math.max(a.x0, s.x0) + Math.min(a.x1, s.x1)) / 2;
    return { i: i + 1, g: staffAt(s, xm).y - staffAt(a, xm).y };
  });
  const cuts = new Set(gaps.sort((a, b) => b.g - a.g).slice(0, systems - 1).map((g) => g.i));
  return staves.map((_, i) => i).filter((i) => i === 0 || cuts.has(i));
}

export const dbgRects: { w: number; b: Uint8Array; raw: Uint8Array }[] = [];

export function scanSheet(full: Gray, opts: ScanOptions = {}): ScanResult {
  const { img, ox, oy } = cropGray(full, opts.crop ?? { x0: 0, y0: 0, x1: 1, y1: 1 });
  const I = new Integral(img);
  const bin = binarize(img, I, 40, KS);
  const staves = detectStaves(bin, img.data, img.w, img.h);
  const used = topOfSystems(staves, opts.voicesPerSystem ?? 1);
  const perStaff = used.map((si) => {
    const R = rectify(img, I, staves[si]!);
    const b = removeLines(R);
    if (env('OMR_DBG', 0)) dbgRects.push({ w: R.w, b, raw: R.bin });
    return { si, R, ...readStaff(b, R.w, R.ridge) };
  });
  const keys = (perStaff.length > 1 ? perStaff.slice(1) : perStaff).map((p) => p.key); // later staves carry no time signature
  const keyCount = new Map<number, number>();
  keys.forEach((k) => keyCount.set(k, (keyCount.get(k) ?? 0) + 1));
  const keySig = [...keyCount.entries()].sort((a, b) => b[1] - a[1] || Math.abs(b[0]) - Math.abs(a[0]))[0]?.[0] ?? 0;
  const notes: ScanNote[] = [];
  for (const p of perStaff) for (const rd of p.reads) {
    const ui = Math.min(p.R.w - 1, Math.round(rd.u));
    const frac = Math.abs(rd.posF - rd.pos);
    const pitchConf = Math.max(0, 1 - 2 * frac);
    const other = rd.posF > rd.pos ? rd.pos + 1 : rd.pos - 1;
    const alts = [other, 2 * rd.pos - other].map((q) => posToMidi(q, keySig));
    notes.push({
      midi: posToMidi(rd.pos, keySig), beats: rd.beats, staff: p.si,
      x: p.R.xs[ui]! + ox, y: p.R.ys[ui]![Math.min(RH - 1, Math.round(rd.v))]! + oy,
      pitchConf, durConf: rd.durConf, pitchAlts: alts, durAlts: rd.durAlts,
    });
  }
  const shift = (s: Staff): Staff => ({ pts: s.pts.map((q) => ({ x: q.x + ox, y: q.y + oy, d: q.d })), x0: s.x0 + ox, x1: s.x1 + ox });
  return { notes, staves: staves.map(shift), used, barlines: perStaff.reduce((a, p) => a + p.barlines, 0), keySig };
}

// Pure DSP helpers for the polyphonic spike. No DOM, no Web Audio: runs in the browser and in node.

const winCache = new Map<number, { w: Float64Array; sum: number }>();

/** Periodic Hann window of length n and its sum (cached). */
export function hannWin(n: number): { w: Float64Array; sum: number } {
  let c = winCache.get(n);
  if (!c) {
    const w = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      sum += w[i]!;
    }
    c = { w, sum };
    winCache.set(n, c);
  }
  return c;
}

/**
 * Amplitude at `freq` of the n-sample Hann-windowed frame centred on sample `centre`.
 * One STFT bin evaluated at an exact frequency (Goertzel). A sine of amplitude a at freq reads a.
 * Samples outside x count as zero.
 */
export function goertzelAmp(x: Float32Array, centre: number, n: number, freq: number, sr: number): number {
  const { w, sum } = hannWin(n);
  const start = Math.round(centre) - (n >> 1);
  const coeff = 2 * Math.cos((2 * Math.PI * freq) / sr);
  let s1 = 0;
  let s2 = 0;
  const i0 = Math.max(0, -start);
  const i1 = Math.min(n, x.length - start);
  for (let i = i0; i < i1; i++) {
    const s = x[start + i]! * w[i]! + coeff * s1 - s2;
    s2 = s1;
    s1 = s;
  }
  // The magnitude stays constant after the last non-zero input, so trailing zeros can be skipped.
  return (2 * Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2))) / sum;
}

/** Hann main-lobe and side-lobe response (1 at 0) for a sine `delta` bins away from the analysed frequency. */
export function hannResponse(delta: number): number {
  const d = Math.abs(delta);
  if (d < 1e-9) return 1;
  if (Math.abs(d - 1) < 1e-6) return 0.5;
  const sinc = Math.sin(Math.PI * d) / (Math.PI * d);
  return Math.abs(sinc / (1 - d * d));
}

/** In-place iterative radix-2 complex FFT. n = re.length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) (re[i] = re[i]! / n), (im[i] = im[i]! / n);
}

export type TemplateHit = { index: number; score: number; gain: number };

/**
 * Finds `tpl` in x with its start in [from, to] by FFT cross-correlation.
 * score = normalised correlation at the peak (1 = exact copy). gain = least-squares scale of tpl.
 */
export function findTemplate(x: Float32Array, tpl: Float32Array, from: number, to: number): TemplateHit | null {
  from = Math.max(0, Math.floor(from));
  to = Math.min(x.length - tpl.length, Math.floor(to));
  if (to < from) return null;
  const segLen = to - from + tpl.length;
  let n = 1;
  while (n < segLen + tpl.length) n <<= 1;
  const ar = new Float64Array(n);
  const ai = new Float64Array(n);
  const br = new Float64Array(n);
  const bi = new Float64Array(n);
  for (let i = 0; i < segLen; i++) ar[i] = x[from + i]!;
  let tplE = 0;
  for (let i = 0; i < tpl.length; i++) {
    br[i] = tpl[i]!;
    tplE += tpl[i]! * tpl[i]!;
  }
  fft(ar, ai);
  fft(br, bi);
  for (let i = 0; i < n; i++) {
    const r = ar[i]! * br[i]! + ai[i]! * bi[i]!;
    const im = ai[i]! * br[i]! - ar[i]! * bi[i]!;
    ar[i] = r;
    ai[i] = im;
  }
  fft(ar, ai, true);
  let best = 0;
  let bestLag = 0;
  for (let lag = 0; lag <= to - from; lag++) {
    const v = Math.abs(ar[lag]!);
    if (v > best) {
      best = v;
      bestLag = lag;
    }
  }
  const index = from + bestLag;
  let segE = 0;
  for (let i = 0; i < tpl.length; i++) segE += x[index + i]! * x[index + i]!;
  const score = segE > 0 && tplE > 0 ? best / Math.sqrt(segE * tplE) : 0;
  return { index, score, gain: tplE > 0 ? best / tplE : 0 };
}

/** Linear sine sweep from f0 to f1 with 10 ms raised-cosine fades. */
export function linearChirp(f0: number, f1: number, dur: number, amp: number, sr: number): Float32Array {
  const n = Math.round(dur * sr);
  const fade = Math.round(0.01 * sr);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const ph = 2 * Math.PI * (f0 * t + ((f1 - f0) * t * t) / (2 * dur));
    let e = 1;
    if (i < fade) e = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
    else if (i > n - fade) e = 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / fade);
    out[i] = amp * e * Math.sin(ph);
  }
  return out;
}

/** 4th-order Butterworth high-pass (two RBJ biquads). Returns a new array. */
export function highpass(x: Float32Array, fc: number, sr: number): Float32Array {
  const w0 = (2 * Math.PI * fc) / sr;
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const cs = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = (1 + cs) / 2 / a0;
  const b1 = -(1 + cs) / a0;
  const b2 = b0;
  const a1 = (-2 * cs) / a0;
  const a2 = (1 - alpha) / a0;
  let y: Float32Array = x;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(y.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) {
      const xi = y[i]!;
      const yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      out[i] = yi;
      x2 = x1; x1 = xi; y2 = y1; y1 = yi;
    }
    y = out;
  }
  return y;
}

/** RMS level in dBFS of consecutive blocks of `blockMs` (the game's 10 ms level). */
export function levelBlocks(x: Float32Array, sr: number, blockMs = 10): Float32Array {
  const n = Math.max(1, Math.round((sr * blockMs) / 1000));
  const out = new Float32Array(Math.floor(x.length / n));
  for (let b = 0; b < out.length; b++) {
    let s = 0;
    for (let i = b * n; i < (b + 1) * n; i++) s += x[i]! * x[i]!;
    out[b] = 10 * Math.log10(s / n + 1e-20);
  }
  return out;
}

/** p-th percentile (0–100) by linear interpolation. NaN for an empty array. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const pos = ((s.length - 1) * p) / 100;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo]! + (s[hi]! - s[lo]!) * (pos - lo);
}

export interface YinOpts {
  threshold?: number;
  fmin?: number;
  fmax?: number;
}

/**
 * YIN (de Cheveigne and Kawahara 2002): cumulative mean normalised difference, first dip under
 * the threshold, descent to the local minimum, parabolic interpolation.
 */
export function yin(
  buf: Float32Array,
  sampleRate: number,
  opts: YinOpts = {},
): { freq: number; clarity: number } | null {
  const { threshold = 0.12, fmin = 400, fmax = 2600 } = opts;
  const tauMin = Math.floor(sampleRate / fmax);
  const tauMax = Math.floor(sampleRate / fmin);
  const W = buf.length - tauMax;
  if (W <= 0 || tauMin < 1) return null;

  const d = new Float32Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) {
      const x = (buf[i] ?? 0) - (buf[i + tau] ?? 0);
      s += x * x;
    }
    d[tau] = s;
  }
  let run = 0;
  for (let tau = 1; tau <= tauMax; tau++) run += d[tau] ?? 0;
  if (run === 0) return null; // digital silence: every difference is zero
  run = 0;
  d[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) {
    run += d[tau] ?? 0;
    d[tau] = ((d[tau] ?? 0) * tau) / (run || 1);
  }

  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if ((d[t] ?? 1) < threshold) {
      while (t + 1 <= tauMax && (d[t + 1] ?? 1) < (d[t] ?? 1)) t++;
      tau = t;
      break;
    }
  }
  if (tau < 0) return null;

  const b = d[tau] ?? 1;
  const a = d[tau - 1] ?? b;
  const c = d[tau + 1] ?? b;
  const denom = a + c - 2 * b;
  const shift = denom ? (a - c) / (2 * denom) : 0;
  return { freq: sampleRate / (tau + shift), clarity: 1 - b };
}

export interface ToneOpts {
  sampleRate?: number;
  length?: number;
  harmonics?: number[];
  noise?: number;
  amp?: number;
  seed?: number;
}

/** Deterministic PRNG in [0, 1): the same seed gives the same noise on every run. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Synthetic tone: harmonics[k] is the amplitude of harmonic k+1. Noise is uniform in ±noise. */
export function tone(freq: number, opts: ToneOpts = {}): Float32Array {
  const { sampleRate = 48000, length = 2048, harmonics = [1], noise = 0, amp = 1, seed = 1 } = opts;
  const rand = mulberry32(seed);
  const out = new Float32Array(length);
  const norm = harmonics.reduce((a, b) => a + Math.abs(b), 0) || 1;
  for (let i = 0; i < length; i++) {
    let s = 0;
    harmonics.forEach((h, k) => {
      s += h * Math.sin((2 * Math.PI * freq * (k + 1) * i) / sampleRate);
    });
    // Normalise only when the caller gave overtones, so a pure tone keeps peak == amp.
    const v = harmonics.length > 1 ? s / norm : s;
    out[i] = amp * v + (noise ? (rand() * 2 - 1) * noise : 0);
  }
  return out;
}

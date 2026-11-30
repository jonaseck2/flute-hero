export interface ToneOpts {
  sampleRate?: number;
  length?: number;
  harmonics?: number[];
  noise?: number;
  amp?: number;
}

/** Synthetic tone: harmonics[k] is the amplitude of harmonic k+1. Noise is uniform in ±noise. */
export function tone(freq: number, opts: ToneOpts = {}): Float32Array {
  const { sampleRate = 48000, length = 2048, harmonics = [1], noise = 0, amp = 1 } = opts;
  const out = new Float32Array(length);
  const norm = harmonics.reduce((a, b) => a + Math.abs(b), 0) || 1;
  for (let i = 0; i < length; i++) {
    let s = 0;
    harmonics.forEach((h, k) => {
      s += h * Math.sin((2 * Math.PI * freq * (k + 1) * i) / sampleRate);
    });
    // Normalise only when the caller gave overtones, so a pure tone keeps peak == amp.
    const v = harmonics.length > 1 ? s / norm : s;
    out[i] = amp * v + (noise ? (Math.random() * 2 - 1) * noise : 0);
  }
  return out;
}

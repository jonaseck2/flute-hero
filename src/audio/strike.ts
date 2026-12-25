import { fft, hannWin } from '../poly/dsp';

const WIN = 1024;
const BANDS = 24;
const LO_HZ = 150;
const HI_HZ = 8000;
/** The reference is the loudest of the blocks 3 to 5 hops (15 to 25 ms) back. */
const LAG = 3;
const REF = 3;
/** Smallest strike level (mean rise in dB over the bands) that counts as a new key press. */
export const STRIKE_DB = 4;

const edges = Array.from({ length: BANDS + 1 }, (_, i) => LO_HZ * (HI_HZ / LO_HZ) ** (i / BANDS));

/** Level per log-spaced band (dB, floor -80) of the WIN samples ending at `end`. */
function bands(buf: Float32Array, end: number, sampleRate: number): number[] {
  const { w } = hannWin(WIN);
  const re = new Float64Array(WIN);
  const im = new Float64Array(WIN);
  for (let i = 0; i < WIN; i++) re[i] = buf[end - WIN + i]! * w[i]!;
  fft(re, im);
  const bin = sampleRate / WIN;
  const out: number[] = [];
  for (let b = 0; b < BANDS; b++) {
    const lo = Math.ceil(edges[b]! / bin);
    const hi = Math.max(edges[b + 1]!, edges[b]! + bin) / bin;
    let e = 0;
    for (let k = lo; k < hi; k++) e += re[k]! ** 2 + im[k]! ** 2;
    out.push(20 * Math.log10((Math.sqrt(e) / WIN) * 4 + 1e-4));
  }
  return out;
}

/**
 * How much a hammer strike stands out in the newest `span` samples: the mean rise in dB over 24 bands (150-8000 Hz)
 * against 15 to 25 ms earlier, the largest value over 5 ms steps. A ringing string that pulses rises slowly and a voice
 * rises in few bands, so both stay low. 0 when the buffer is too short.
 */
export function strikeLevel(buf: Float32Array, sampleRate: number, span: number): number {
  const hop = Math.round(sampleRate * 0.005);
  const steps = Math.min(Math.max(1, Math.ceil(span / hop)), Math.floor((buf.length - WIN) / hop) - LAG - REF + 2);
  if (steps < 1) return 0;
  const b: number[][] = [];
  for (let i = 0; i < steps + LAG + REF - 1; i++) b.push(bands(buf, buf.length - i * hop, sampleRate));
  let best = 0;
  for (let i = 0; i < steps; i++) {
    let sum = 0;
    for (let k = 0; k < BANDS; k++) {
      let ref = -Infinity;
      for (let r = 0; r < REF; r++) ref = Math.max(ref, b[i + LAG + r]![k]!);
      sum += Math.max(0, b[i]![k]! - ref);
    }
    best = Math.max(best, sum / BANDS);
  }
  return best;
}

import type { Song, TimeSig } from '../song/types';
import { barLength } from '../song/constants';
import { DRUM_GAIN, ROLL_DB, ROLL_STROKES, FLAM_MS, PHRASE_BARS } from './drumConfig';

export type DrumVoice = 'tap' | 'accent' | 'roll' | 'rim' | 'bass';
export type Tier = 1 | 2 | 3 | 4;
/** `t` is seconds from the song's beat 0 at the given tempo. */
export type Hit = { t: number; voice: DrumVoice; gain: number };
/** `beat` is relative to the bar start. `delay` (seconds) is added after the beat is converted to time: the flam. */
export type PatternHit = { beat: number; voice: DrumVoice; gain: number; delay?: number };

/** Strong beats, in quarter-note beats from the bar start. 6/8 is eighths in two groups of three. */
function strongBeats(timeSig: TimeSig): number[] {
  const [n, d] = timeSig;
  if (d === 8) return [0, 1.5];
  if (n === 2) return [0, 1];
  if (n === 4) return [0, 2];
  return [0];
}

/**
 * One bar of drum strokes. Tier 1 is a tap on beat 1, tier 2 right-left eighths with accents on the strong beats,
 * tier 3 adds a roll in the last beat of a bar that is followed by a phrase start (`phraseStart` = the next bar opens a
 * phrase; the roll replaces that beat's eighths), tier 4 adds a flam and a bass drum on the strong beats.
 */
export function barPattern(timeSig: TimeSig, tier: Tier, phraseStart: boolean): PatternHit[] {
  if (tier === 1) return [{ beat: 0, voice: 'tap', gain: DRUM_GAIN.tap }];
  const len = barLength(timeSig);
  const strong = strongBeats(timeSig);
  const rolling = tier >= 3 && phraseStart;
  const out: PatternHit[] = [];
  for (let beat = 0; beat < len; beat += 0.5) {
    if (rolling && beat >= len - 1) continue;
    out.push(strong.includes(beat)
      ? { beat, voice: 'accent', gain: DRUM_GAIN.accent }
      : { beat, voice: 'tap', gain: DRUM_GAIN.tap });
  }
  if (rolling) {
    for (let k = 0; k < ROLL_STROKES; k++) {
      out.push({ beat: len - 1 + k / ROLL_STROKES, voice: 'roll', gain: DRUM_GAIN.tap * 10 ** (ROLL_DB / 20) });
    }
  }
  if (tier === 4) {
    for (const beat of strong) {
      out.push({ beat, voice: 'accent', gain: DRUM_GAIN.accent, delay: FLAM_MS / 1000 });
      out.push({ beat, voice: 'bass', gain: DRUM_GAIN.bass });
    }
  }
  return out;
}

/**
 * The drum track of a song. Bar b starts at beat `pickupBeats + b * barLength`, bar 0 is the first full bar. A phrase
 * is PHRASE_BARS bars. `tempo` is the factor on `song.bpm`. `tierAtBar` is asked once per bar, in order.
 */
export function drumHits(song: Song, tempo: number, tierAtBar: (bar: number) => Tier): Hit[] {
  const spb = 60 / (song.bpm * tempo);
  const len = barLength(song.timeSig);
  const end = song.notes.reduce((m, n) => Math.max(m, n.beat + n.beats), 0);
  const bars = Math.max(0, Math.ceil((end - song.pickupBeats) / len - 1e-9));
  const hits: Hit[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const tier = tierAtBar(bar);
    const start = song.pickupBeats + bar * len;
    for (const p of barPattern(song.timeSig, tier, (bar + 1) % PHRASE_BARS === 0)) {
      hits.push({ t: (start + p.beat) * spb + (p.delay ?? 0), voice: p.voice, gain: p.gain });
    }
  }
  return hits.sort((a, b) => a.t - b.t);
}

type Biquad = (x: Float32Array) => Float32Array;
/** RBJ biquad, Q 0.707, applied four times: 48 dB per octave. */
function cascade(kind: 'lp' | 'hp', fc: number, sampleRate: number): Biquad {
  const w0 = (2 * Math.PI * fc) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const a0 = 1 + alpha;
  const b = kind === 'lp' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  const [b0, b1, b2] = b.map((v) => v / a0) as [number, number, number];
  const a1 = (-2 * cos) / a0, a2 = (1 - alpha) / a0;
  return (x) => {
    let cur = x;
    for (let pass = 0; pass < 4; pass++) {
      const y = new Float32Array(cur.length);
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = 0; i < cur.length; i++) {
        const v = b0 * cur[i]! + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
        x2 = x1; x1 = cur[i]!; y2 = y1; y1 = v; y[i] = v;
      }
      cur = y;
    }
    return cur;
  };
}

function noise(n: number, seed: number): Float32Array {
  const out = new Float32Array(n);
  let s = seed;
  for (let i = 0; i < n; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; out[i] = (s / 2 ** 32) * 2 - 1; }
  return out;
}

function normalise(x: Float32Array): Float32Array {
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < x.length; i++) x[i] = x[i]! / peak;
  return x;
}

/** Smooth start (`attackS`) and exponential decay with time constant `decayS`. */
const envelope = (i: number, sampleRate: number, attackS: number, decayS: number) =>
  Math.min(1, i / (attackS * sampleRate)) * Math.exp(-i / (decayS * sampleRate));

/**
 * The five voices at `sampleRate`, each normalised to peak 1 (the hit gain sets the level). Energy stays out of the
 * 400-2600 Hz YIN band: snare body below 400 Hz, snare rattle and rim above 3 kHz, bass drum 55-80 Hz. Deterministic.
 */
export function renderVoices(sampleRate: number): Record<DrumVoice, Float32Array> {
  const sr = sampleRate;
  const len = (s: number) => Math.round(s * sr);
  const hp = cascade('hp', 3500, sr);
  // sine at `f0` falling to `f1`, so the body has no steady pitch in the YIN band
  const sweep = (n: number, f0: number, f1: number, decayS: number, attackS: number) => {
    const y = new Float32Array(n);
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const f = f1 + (f0 - f1) * Math.exp(-i / (0.03 * sr));
      phase += (2 * Math.PI * f) / sr;
      y[i] = Math.sin(phase) * envelope(i, sr, attackS, decayS);
    }
    return y;
  };
  const snare = (bodyF: number, total: number, rattleDecay: number, seed: number) => {
    const n = len(total);
    const body = sweep(n, bodyF, bodyF * 0.7, 0.05, 0.002);
    const rattle = normalise(hp(noise(n, seed)));
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = body[i]! + 0.35 * rattle[i]! * envelope(i, sr, 0.001, rattleDecay);
    return normalise(out);
  };
  const rimN = len(0.04);
  const rim = hp(noise(rimN, 777));
  for (let i = 0; i < rimN; i++) rim[i] = rim[i]! * envelope(i, sr, 0.0005, 0.008);
  return {
    accent: snare(200, 0.18, 0.06, 101),
    tap: snare(170, 0.12, 0.035, 202),
    roll: snare(190, 0.07, 0.02, 303),
    rim: normalise(rim),
    bass: normalise(sweep(len(0.3), 80, 55, 0.12, 0.004)),
  };
}

/** Sums every hit's voice, scaled by its gain, into a new buffer of `length` samples. Hits past the end are cut. */
export function mixHits(hits: Hit[], voices: Record<DrumVoice, Float32Array>, sampleRate: number, length: number): Float32Array {
  const out = new Float32Array(length);
  for (const h of hits) {
    const v = voices[h.voice];
    const at = Math.round(h.t * sampleRate);
    const n = Math.min(v.length, length - at);
    for (let i = 0; i < n; i++) out[at + i]! += v[i]! * h.gain;
  }
  return out;
}

/** In-place radix-2 FFT. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const ang = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
        const a = start + k, b = a + size / 2;
        const tr = re[b]! * wr - im[b]! * wi, ti = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - tr; im[b] = im[a]! - ti;
        re[a] = re[a]! + tr; im[a] = im[a]! + ti;
      }
    }
  }
}

/** Share of the buffer's spectral energy between `lo` and `hi` Hz. Zero-padded to a power of two. */
export function bandFraction(buf: Float32Array, sampleRate: number, lo = 400, hi = 2600): number {
  let n = 1;
  while (n < buf.length) n <<= 1;
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < buf.length; i++) re[i] = buf[i]!;
  fft(re, im);
  let inBand = 0, total = 0;
  for (let k = 1; k <= n / 2; k++) {
    const e = re[k]! ** 2 + im[k]! ** 2;
    const f = (k * sampleRate) / n;
    total += e;
    if (f >= lo && f <= hi) inBand += e;
  }
  return total > 0 ? inBand / total : 0;
}

import type { Song } from '../../src/song/types';

/** Deterministic noise in 0..1. */
export function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One struck note: 8 slightly stretched partials on three strings, exponential decay, a damper and a hammer noise.
 * `cents` is the piano's offset, `spread` the detuning between the strings of one key, which makes the level pulse.
 */
export function strike(out: Float32Array, sr: number, midi: number, t0: number, hold: number, o: { cents: number; spread?: number; amp?: number; r: () => number }): void {
  const start = Math.round(t0 * sr);
  const len = Math.round((hold + 0.36) * sr);
  const amp0 = o.amp ?? 0.07;
  const B = 3e-4 * 2 ** ((midi - 60) / 12);
  for (const s of [0, o.spread ?? 1.5, -(o.spread ?? 1.5)]) {
    const f0 = 440 * 2 ** ((midi - 69 + (o.cents + s) / 100) / 12);
    for (let k = 1; k <= 8; k++) {
      const f = k * f0 * Math.sqrt(1 + B * k * k);
      const tau = (1.6 / (1 + 0.35 * (k - 1))) * 2 ** (-(midi - 60) / 24);
      const ph = 2 * Math.PI * o.r();
      for (let i = 0; i < len && start + i < out.length; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.003) * Math.exp(-t / tau) * (t > hold ? Math.exp(-(t - hold) / 0.08) : 1);
        out[start + i]! += (amp0 / k ** 1.3) * env * Math.sin(2 * Math.PI * f * t + ph);
      }
    }
  }
  for (let i = 0; i < 0.02 * sr && start + i < out.length; i++) out[start + i]! += amp0 * 0.7 * (o.r() * 2 - 1) * Math.exp(-i / (0.005 * sr));
}

/** A melody on a synthesised piano. Returns the audio and the time of each note. */
export function renderPiano(song: Song, o: { sampleRate: number; cents: number; tempo?: number; spread?: number; lead?: number; legato?: number; seed?: number }): { audio: Float32Array; times: number[] } {
  const r = rng(o.seed ?? 1);
  const spb = 60 / (song.bpm * (o.tempo ?? 1));
  const lead = o.lead ?? 0.5;
  const first = song.notes[0]!.beat;
  const end = song.notes.at(-1)!;
  const audio = new Float32Array(Math.ceil((lead + (end.beat + end.beats - first) * spb + 1.5) * o.sampleRate));
  for (let i = 0; i < audio.length; i++) audio[i] = 0.0005 * (r() * 2 - 1);
  const times = song.notes.map((n) => lead + (n.beat - first) * spb);
  song.notes.forEach((n, i) => strike(audio, o.sampleRate, n.midi, times[i]!, n.beats * spb * (o.legato ?? 0.9), { cents: o.cents, spread: o.spread, r }));
  return { audio, times };
}

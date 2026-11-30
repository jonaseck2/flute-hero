// Synthetic recordings for the verifier tests and `npm run poly:verify -- --synth`.
// Models: speaker playback delayed and scaled, recorder-like players with timing and pitch jitter, room noise.
import { BUFFER_LEAD_S, midiToHz, renderPlayback, type Part, type Sidecar, type TakePlan } from './takes';

export type SimOpts = {
  sampleRate?: number;
  seed?: number;
  /** Speaker-to-mic round trip. */
  delayMs?: number;
  /** Speaker-to-mic gain applied to the playback buffer. */
  speakerGain?: number;
  /** Peak amplitude per player at the mic. */
  amp?: Partial<Record<Part, number>>;
  /** Uniform onset jitter ±ms (the child is not a metronome). */
  jitterMs?: number;
  /** Uniform pitch error ±cents per note. */
  centsJitter?: number;
  /** Room noise RMS in dBFS. */
  noiseDb?: number;
  /** Note indexes the player does not play. */
  silent?: number[];
};

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Soprano: strong f0, weak h2/h3, a small half-integer partial at 1.5 f0. Alto: odd h3 above h2.
const TIMBRE: Record<Part, { mult: number; amp: number }[]> = {
  soprano: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.25 }, { mult: 3, amp: 0.08 }, { mult: 1.5, amp: 0.02 }],
  alto: [{ mult: 1, amp: 1 }, { mult: 2, amp: 0.08 }, { mult: 3, amp: 0.2 }, { mult: 1.5, amp: 0.02 }],
};

export function simulateRecording(plan: TakePlan, opts: SimOpts = {}): { samples: Float32Array; sidecar: Sidecar } {
  const sr = opts.sampleRate ?? 48000;
  const rand = rng(opts.seed ?? 1);
  const delay = Math.round(((opts.delayMs ?? 40) / 1000) * sr);
  const recLead = Math.round(0.4 * sr);
  const expectedChirp = recLead + Math.round(BUFFER_LEAD_S * sr);
  const P = expectedChirp + delay;
  const total = P + Math.ceil((plan.durationS + 0.3) * sr);
  const out = new Float32Array(total);

  const play = renderPlayback(plan, sr);
  const g = opts.speakerGain ?? 0.5;
  const off = recLead + delay;
  for (let i = 0; i < play.length && off + i < total; i++) out[off + i] = play[i]! * g;

  const amp: Record<Part, number> = { soprano: 0.15, alto: 0.12, ...opts.amp };
  const jit = (opts.jitterMs ?? 15) / 1000;
  const cj = opts.centsJitter ?? 10;
  const silent = new Set(opts.silent ?? []);
  plan.notes.forEach((n, idx) => {
    const next = plan.notes.find((m, j) => j > idx && m.part === n.part);
    const adjacent = next !== undefined && next.t - (n.t + n.dur) < 0.03;
    const same = adjacent && next!.play === n.play;
    const startJ = (rand() * 2 - 1) * jit;
    const cents = (rand() * 2 - 1) * cj;
    if (silent.has(idx)) return;
    const f = midiToHz(n.play) * 2 ** (cents / 1200);
    const s0 = P + Math.round((n.t + startJ) * sr);
    const s1 = P + Math.round((n.t + n.dur) * sr);
    const ramp = 0.015 * sr;
    const rel = 0.02 * sr;
    const floor = same ? 10 ** (-10 / 20) : adjacent ? 0 : 0;
    const norm = TIMBRE[n.part].reduce((a, h) => a + h.amp, 0);
    for (let i = Math.max(0, s0); i < Math.min(total, s1); i++) {
      const x = (i - s0) / sr;
      let env = Math.min(1, (i - s0) / ramp);
      const toEnd = s1 - i;
      if (toEnd < rel) env *= floor + (1 - floor) * (toEnd / rel);
      let v = 0;
      for (const h of TIMBRE[n.part]) v += h.amp * Math.sin(2 * Math.PI * f * h.mult * x);
      const breath = (rand() * 2 - 1) * 0.02;
      out[i] = out[i]! + amp[n.part] * env * (v / norm + breath);
    }
  });

  const nRms = 10 ** ((opts.noiseDb ?? -60) / 20) * Math.sqrt(3);
  for (let i = 0; i < total; i++) out[i] = Math.max(-1, Math.min(1, out[i]! + (rand() * 2 - 1) * nRms));

  const sidecar: Sidecar = { ...plan, sampleRate: sr, expectedChirpSample: expectedChirp, ua: 'synthetic', recordedAt: '2026-11-30T00:00:00Z' };
  return { samples: out, sidecar };
}

import { INSTRUMENTS, type InstrumentId } from '../../src/song/instruments';
import type { Song } from '../../src/song/types';
import { mulberry32 } from './tone';

/** Imperfections a virtual player can add. Note indices count notes in beat order. */
export interface PerformanceOpts {
  /** Speed factor: 1.5 plays 50 % faster than the song's bpm. */
  tempo?: number;
  /** Slow tempo drift like a person's: the beat length swings ±driftPct % over driftPeriodS seconds. */
  driftPct?: number;
  driftPeriodS?: number;
  /** Each note starts uniformly within ±jitterMs of its beat. */
  jitterMs?: number;
  /** Every note starts this much late. */
  lateMs?: number;
  /** Note index → ms this single note starts late (negative: early). The previous note, if adjacent, ends with it. */
  shiftMs?: Record<number, number>;
  /** Whole performance sharp (positive) or flat. */
  centsOffset?: number;
  /** Peak of a 5 Hz sinusoidal pitch wobble, in cents. */
  wobbleCents?: number;
  /** Band-passed breath noise, RMS relative to the tone's RMS (0.3 = 30 %). */
  breathNoise?: number;
  /** Breath noise in the first 50 ms of every note only, RMS relative to the tone (a hissy attack). */
  attackNoise?: number;
  /** These notes jump +12 for their first 80 ms (an overblown attack). */
  squeakAt?: number[];
  /** Note index → MIDI actually played. */
  wrongAt?: Record<number, number>;
  /** Equal adjacent notes are slurred: no tongued dip, one continuous tone. */
  mergeRepeats?: boolean;
  /** Every note is tongued: a 25 ms -10 dB dip (instead of the silent gap) before each note that follows another. */
  tongueAll?: boolean;
  /** These notes are slurred into from the previous note: no gap, no dip, no envelope ramp, one continuous tone. */
  slurAt?: number[];
  /** Silent articulation gap between different adjacent notes, in ms (default 15). */
  gapMs?: number;
  /** Overtone amplitudes (fundamental first), default [1, 0.3, 0.15]. */
  harmonics?: number[];
  /** Level change in dB, default 0. */
  gainDb?: number;
  /** Instrument that plays the written notes: sounding MIDI = written − writtenOffset (default soprano). */
  instrument?: InstrumentId;
  seed?: number;
  sampleRate?: number;
}

export type PlannedNote = { i: number; midi: number; scoreMidi: number; start: number; end: number };

export const LEAD_S = 1.5;
export const TAIL_S = 2.5;
const AMP = 0.3;
const DEFAULT_HARMONICS = [1, 0.3, 0.15];
// A tongued repeat: 25 ms at -10 dB. mic.ts measures level over the last 10 ms, so the 6 dB rule sees it.
const DIP_S = 0.025;
const GAP_S = 0.015;
const RAMP_S = 0.003;
const SQUEAK_S = 0.08;
const WOBBLE_HZ = 5;
const ATTACK_S = 0.05;

/** Sounding Hz of a written note: sounding MIDI = written − writtenOffset (soprano: one octave above). */
const hz = (written: number, writtenOffset: number): number => 440 * 2 ** ((written - writtenOffset - 69) / 12);

type Plan = PlannedNote & { sameNext: boolean; adjacent: boolean; mergedPrev: boolean; slurNext: boolean };

function plan(song: Song, opts: PerformanceOpts): Plan[] {
  const { tempo = 1, jitterMs = 0, lateMs = 0, shiftMs = {}, wrongAt = {}, mergeRepeats = false, slurAt = [], seed = 1 } = opts;
  const rand = mulberry32(seed);
  const spb = 60 / (song.bpm * tempo);
  const { driftPct = 0, driftPeriodS = 12 } = opts;
  // Seconds from beat 0 to `beat`, integrating the drifting beat length.
  const at = (beat: number): number => {
    if (!driftPct) return beat * spb;
    let t = 0;
    for (let b = 0; b < beat - 1e-9; b += 0.05) {
      t += Math.min(0.05, beat - b) * spb * (1 + (driftPct / 100) * Math.sin((2 * Math.PI * t) / driftPeriodS));
    }
    return t;
  };
  const sorted = [...song.notes].sort((a, b) => a.beat - b.beat);
  const shift = sorted.map((_, i) => (lateMs + (shiftMs[i] ?? 0) + (jitterMs ? (rand() * 2 - 1) * jitterMs : 0)) / 1000);
  const out: Plan[] = [];
  sorted.forEach((n, i) => {
    const next = sorted[i + 1];
    const adjacent = next !== undefined && next.beat <= n.beat + n.beats + 1e-6;
    const sameNext = adjacent && next.midi === n.midi;
    const start = LEAD_S + at(n.beat) + shift[i]!;
    const end = adjacent ? LEAD_S + at(next.beat) + shift[i + 1]! : LEAD_S + at(n.beat + n.beats) + shift[i]!;
    const prev = out[i - 1];
    out.push({
      i,
      midi: wrongAt[i] ?? n.midi,
      scoreMidi: n.midi,
      start,
      end,
      adjacent,
      sameNext,
      mergedPrev: (mergeRepeats && prev !== undefined && prev.sameNext) || (prev !== undefined && prev.adjacent && slurAt.includes(i)),
      slurNext: adjacent && slurAt.includes(i + 1),
    });
  });
  return out;
}

/** Start and end (seconds into the rendered audio) and the pitch of every note as played. */
export function plannedNotes(song: Song, opts: PerformanceOpts = {}): PlannedNote[] {
  return plan(song, opts).map(({ i, midi, scoreMidi, start, end }) => ({ i, midi, scoreMidi, start, end }));
}

/**
 * Renders a recorder-like performance of a song: harmonics 1, 0.3, 0.15, 1.5 s lead, 2.5 s tail,
 * tongued repeats as 25 ms dips at -10 dB, 15 ms gaps between different adjacent notes.
 */
export function renderPerformance(song: Song, opts: PerformanceOpts = {}): Float32Array {
  const HARMONICS = opts.harmonics ?? DEFAULT_HARMONICS;
  const NORM = HARMONICS.reduce((a, b) => a + b, 0);
  const gain = 10 ** ((opts.gainDb ?? 0) / 20);
  const { centsOffset = 0, wobbleCents = 0, breathNoise = 0, attackNoise = 0, squeakAt = [], mergeRepeats = false, tongueAll = false, seed = 1 } = opts;
  const rate = opts.sampleRate ?? 48000;
  const notes = plan(song, opts);
  const writtenOffset = INSTRUMENTS[opts.instrument ?? 'soprano'].writtenOffset;
  const lastEnd = Math.max(...notes.map((n) => n.end));
  const total = Math.ceil((lastEnd + TAIL_S) * rate);
  const buf = new Float32Array(total);
  const env = new Float32Array(total);
  const att = new Uint8Array(total);
  const squeak = new Set(squeakAt);
  const dipN = Math.round(DIP_S * rate);
  const gapN = Math.round(((opts.gapMs ?? GAP_S * 1000) / 1000) * rate);
  const ramp = Math.round(RAMP_S * rate);
  const dipGain = 10 ** (-10 / 20);
  let phase = 0;

  notes.forEach((n, idx) => {
    const start = Math.round(n.start * rate);
    const end = Math.round(n.end * rate);
    const slurOut = (mergeRepeats && n.sameNext) || n.slurNext;
    if (!n.mergedPrev) phase = 0;
    const f0 = hz(n.midi, writtenOffset) * 2 ** (centsOffset / 1200);
    for (let k = Math.max(0, start); k < end && k < total; k++) {
      const t = (k - start) / rate;
      let f = f0;
      if (wobbleCents) f *= 2 ** ((wobbleCents * Math.sin(2 * Math.PI * WOBBLE_HZ * t)) / 1200);
      if (squeak.has(idx) && t < SQUEAK_S) f *= 2;
      let a = 0;
      HARMONICS.forEach((h, j) => (a += h * Math.sin((j + 1) * phase)));
      phase += (2 * Math.PI * f) / rate;
      let e = 1;
      if (!n.mergedPrev) e = Math.min(e, (k - start) / ramp);
      if (!slurOut) e = Math.min(e, (end - k) / ramp);
      if (n.sameNext && !slurOut && k >= end - dipN) e *= dipGain;
      else if (n.adjacent && !n.sameNext && !slurOut) {
        if (tongueAll) {
          if (k >= end - dipN) e *= dipGain;
        } else if (k >= end - gapN) e = 0;
      }
      buf[k] = gain * (AMP / NORM) * a * e;
      env[k] = e;
      if (t < ATTACK_S && !n.mergedPrev) att[k] = 1;
    }
  });

  if (breathNoise > 0 || attackNoise > 0) {
    // White noise through an RBJ band-pass (centre 2.5 kHz, Q 1), scaled so its RMS is breathNoise
    // times the tone's RMS, then gated by the note envelope.
    const rand = mulberry32(seed ^ 0x5eed);
    const w0 = (2 * Math.PI * 2500) / rate;
    const alpha = Math.sin(w0) / 2;
    const a0 = 1 + alpha;
    const [b0, b2, a1, a2] = [alpha / a0, -alpha / a0, (-2 * Math.cos(w0)) / a0, (1 - alpha) / a0];
    const noise = new Float32Array(total);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    let ss = 0;
    for (let k = 0; k < total; k++) {
      const x = rand() * 2 - 1;
      const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, x, y1, y];
      noise[k] = y;
      ss += y * y;
    }
    const noiseRms = Math.sqrt(ss / total) || 1;
    const toneRms = gain * (AMP / NORM) * Math.sqrt(HARMONICS.reduce((s, h) => s + h * h, 0) / 2);
    const g = (breathNoise * toneRms) / noiseRms;
    const ga = (attackNoise * toneRms) / noiseRms;
    for (let k = 0; k < total; k++) buf[k] = buf[k]! + (g + (att[k] ? ga : 0)) * noise[k]! * env[k]!;
  }
  return buf;
}

/** Sums several renderings, padding the shorter ones with silence. */
export function mixParts(bufs: Float32Array[]): Float32Array {
  const out = new Float32Array(Math.max(0, ...bufs.map((b) => b.length)));
  for (const b of bufs) for (let i = 0; i < b.length; i++) out[i] = out[i]! + b[i]!;
  return out;
}

/** Overtone amplitudes per timbre. Alto and soprano A are from `src/poly/simulate.ts` TIMBRE; B and tenor are distinct stand-ins. */
export const TIMBRES: Record<'sopranoA' | 'sopranoB' | 'alto' | 'tenor', number[]> = {
  sopranoA: [1, 0.25, 0.08],
  sopranoB: [1, 0.45, 0.2],
  alto: [1, 0.08, 0.2],
  tenor: [1, 0.15, 0.35],
};

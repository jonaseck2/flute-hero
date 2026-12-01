import type { Note } from '../song/types';
import type { RawNote } from './segment';

const MIN_BPM = 50;
const MAX_BPM = 160;
const DEFAULT_BPM = 100;
const EIGHTH_TOLERANCE = 0.1;
const EIGHTH_PENALTY = 0.05;
/** A gap shorter than this between a note's end and the next onset counts as articulation. */
const LEGATO_GAP_S = 0.15;

const dist = (x: number, step: number) => Math.abs(x - Math.round(x / step) * step);
const snap = (x: number, step: number) => Math.round(x / step) * step;

/** Search range and step of the beat-0 phase, in beats. */
const PHASE_STEPS = 12;
const PHASE_STEP = 0.01;
/** Thirds must beat quarters by this much (in beats) in a beat with fewer than 3 onsets. */
const THIRDS_PENALTY = 0.08;
/** A beat votes for triplets when thirds beat quarters by this much. */
const THIRDS_VOTE = 0.03;
/** A take uses thirds only when this many beats vote for them. Spurious votes are rare. */
const THIRDS_VOTES_NEEDED = 2;

type Grid = 4 | 3;
const stepOf = (g: Grid) => 1 / g;

/**
 * Picks a grid per beat from the onsets in that beat. Quarters are the prior. A take with fewer
 * than THIRDS_VOTES_NEEDED clear triplet beats uses quarters throughout, because a 40 ms jitter
 * makes a lone eighth-note pair look like a triplet.
 */
function gridPlan(pos: number[]): { grids: Map<number, Grid>; cost: number } {
  const byBeat = new Map<number, number[]>();
  let cost = 0;
  for (const b of pos) {
    const k = Math.floor(b + 1e-9);
    const list = byBeat.get(k) ?? [];
    list.push(b - k);
    byBeat.set(k, list);
    if (dist(b, 0.5) > EIGHTH_TOLERANCE) cost += EIGHTH_PENALTY;
  }
  const fits = new Map<number, { cq: number; ct: number; n: number }>();
  let votes = 0;
  for (const [k, offs] of byBeat) {
    const cq = offs.reduce((s, o) => s + dist(o, 1 / 4), 0);
    const ct = offs.reduce((s, o) => s + dist(o, 1 / 3), 0);
    fits.set(k, { cq, ct, n: offs.length });
    if (cq - ct > THIRDS_VOTE) votes++;
  }
  const grids = new Map<number, Grid>();
  for (const [k, { cq, ct, n }] of fits) {
    const thirds = votes >= THIRDS_VOTES_NEEDED && ct + (n >= 3 ? 0 : THIRDS_PENALTY) < cq;
    grids.set(k, thirds ? 3 : 4);
    cost += thirds ? ct : cq;
  }
  return { grids, cost };
}

/**
 * Beat positions of the onsets at one tempo. Beat 0 is the first onset, nudged by the phase that
 * fits the whole take best so one jittered first onset does not shift the grid.
 */
function positions(onsets: number[], bpm: number): { pos: number[]; cost: number } {
  const t0 = onsets[0] as number;
  const base = onsets.map((t) => ((t - t0) * bpm) / 60);
  let best = { pos: base, cost: Infinity, abs: Infinity };
  for (let i = -PHASE_STEPS; i <= PHASE_STEPS; i++) {
    const shift = i * PHASE_STEP;
    const pos = base.map((b) => b - shift);
    const cost = gridPlan(pos).cost;
    if (cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) <= 1e-9 && Math.abs(shift) < best.abs)) {
      best = { pos, cost, abs: Math.abs(shift) };
    }
  }
  return best;
}

/** Spans of 1 to SPAN_MAX consecutive gaps are scored. Longer spans average out onset jitter. */
const SPAN_MAX = 1;
/** Spans longer than this many beats are ignored: drift over them is larger than the grid. */
const SPAN_BEATS_MAX = 8;
/** Grid error, in beats, that counts as a full miss. */
const SPAN_TOL = 0.2;
/** Extra cost of a span that needs a sixteenth or a triplet grid. */
const SIXTEENTH_COST = 0.25;
const TRIPLET_COST = 0.4;
/** How far the grid fit may move the rough tempo. */
const REFINE = 0.02;
/** Weight of the prior toward 100 bpm, per octave away. */
const BPM_PRIOR = 0.1;

const miss = (e: number): number => Math.min(1, (e / SPAN_TOL) ** 2);

function spanCost(beats: number): number {
  return Math.min(miss(dist(beats, 1 / 2)), miss(dist(beats, 1 / 4)) + SIXTEENTH_COST, miss(dist(beats, 1 / 3)) + TRIPLET_COST);
}

/** The bpm in lo..hi whose grid fits the onsets best, positions measured from the first onset. */
function fitBpm(onsets: number[], lo: number, hi: number): number {
  let best = DEFAULT_BPM;
  let bestCost = Infinity;
  for (let bpm = lo; bpm <= hi + 1e-9; bpm += 0.25) {
    const c = positions(onsets, bpm).cost;
    if (c < bestCost - 1e-9 || (Math.abs(c - bestCost) <= 1e-9 && Math.abs(bpm - 100) < Math.abs(best - 100))) {
      best = bpm;
      bestCost = c;
    }
  }
  return best;
}

/** The bpm in 50-160 whose note-to-note gaps read as the plainest notation. */
function roughBpm(onsets: number[]): number {
  let best = DEFAULT_BPM;
  let bestCost = Infinity;
  for (let bpm = MIN_BPM; bpm <= MAX_BPM + 1e-9; bpm += 0.25) {
    const bps = bpm / 60;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < onsets.length; i++) {
      for (let k = 1; k <= SPAN_MAX && i + k < onsets.length; k++) {
        const beats = ((onsets[i + k] as number) - (onsets[i] as number)) * bps;
        if (beats > SPAN_BEATS_MAX) break;
        sum += spanCost(beats);
        count++;
      }
    }
    const c = (count ? sum / count : 0) + BPM_PRIOR * Math.abs(Math.log2(bpm / DEFAULT_BPM));
    if (c < bestCost - 1e-9) {
      best = bpm;
      bestCost = c;
    }
  }
  return best;
}

/**
 * With a hint: the best grid fit within hint +-15%. Without: two steps. The note-to-note gaps pick
 * the rough tempo, then the grid fit refines it within +-REFINE. Searching the whole 50-160 range
 * by grid fit alone let a few per cent of tempo drift decide between unrelated tempos: two phones
 * recording one take read 155 and 90 bpm (2026-12-01).
 */
export function estimateBpm(raws: RawNote[], hint?: number): number {
  if (raws.length < 2) return DEFAULT_BPM;
  const onsets = raws.map((r) => r.t);
  const clamp = (x: number) => Math.min(MAX_BPM, Math.max(MIN_BPM, x));
  if (hint !== undefined) return fitBpm(onsets, clamp(hint * 0.85), clamp(hint * 1.15));
  const rough = roughBpm(onsets);
  const q = (x: number) => Math.round(x * 4) / 4;
  return fitBpm(onsets, clamp(q(rough * (1 - REFINE))), clamp(q(rough * (1 + REFINE))));
}

function snapWith(x: number, grids: Map<number, Grid>): { v: number; step: number } {
  const k = Math.floor(x + 1e-9);
  const g = grids.get(k);
  if (g) return { v: snap(x, stepOf(g)), step: stepOf(g) };
  const q = snap(x, 1 / 4);
  const t = snap(x, 1 / 3);
  return Math.abs(x - t) < Math.abs(x - q) - 1e-9 ? { v: t, step: 1 / 3 } : { v: q, step: 1 / 4 };
}

const round12 = (x: number) => Math.round(x * 12) / 12 + 0;

export function quantize(raws: RawNote[], bpm: number): Note[] {
  if (raws.length === 0) return [];
  const spb = 60 / bpm;
  const { pos } = positions(raws.map((r) => r.t), bpm);
  const grids = gridPlan(pos).grids;
  const starts = pos.map((p) => snapWith(p, grids));
  // Onsets closer than one grid unit snap to the same point. Push each start past the previous one.
  for (let i = 1; i < starts.length; i++) {
    const prev = starts[i - 1] as { v: number; step: number };
    const cur = starts[i] as { v: number; step: number };
    if (cur.v <= prev.v + 1e-9) starts[i] = { v: round12(prev.v + cur.step), step: cur.step };
  }

  return raws.map((r, i) => {
    const s = starts[i] as { v: number; step: number };
    const rawEnd = pos[i] as number + r.dur / spb;
    const next = raws[i + 1];
    const nextStart = starts[i + 1];
    const gap = next ? next.t - (r.t + r.dur) : Infinity;
    let end: number;
    if (next && nextStart && gap < LEGATO_GAP_S) end = nextStart.v;
    else end = snapWith(rawEnd, grids).v;
    let beats = Math.max(s.step, end - s.v);
    if (nextStart) beats = Math.min(beats, nextStart.v - s.v);
    return { midi: r.midi, beat: Math.max(0, round12(s.v)), beats: Math.max(1 / 12, round12(beats)) };
  });
}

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

/** Searches 50-160 bpm, or hint +-15% when given. Ties go to the bpm nearest 100. */
export function estimateBpm(raws: RawNote[], hint?: number): number {
  if (raws.length < 2) return DEFAULT_BPM;
  const onsets = raws.map((r) => r.t);
  let lo = MIN_BPM;
  let hi = MAX_BPM;
  if (hint !== undefined) {
    lo = Math.min(MAX_BPM, Math.max(MIN_BPM, hint * 0.85));
    hi = Math.min(MAX_BPM, Math.max(MIN_BPM, hint * 1.15));
  }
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

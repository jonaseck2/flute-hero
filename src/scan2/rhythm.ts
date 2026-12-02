// Bar repair: a bar whose lengths do not add up to the time signature is wrong somewhere. Change the fewest,
// least certain note types so it sums, using the classifier's probabilities as the cost.
import { NOTE_TYPE_BEATS } from './classes';

export type RhythmNote = { x: number; beats: number };
export type TimeSig = { num: number; den: number };

const UNIT = 16; // work in sixteenths of a beat so sums are exact integers
const EPS = 1e-6;

/**
 * notes sorted by x; barXs sorted x of bar lines; durProbs[i] = probabilities over NOTE_TYPES for note i.
 * Returns repaired beats per note. A first or last bar that is merely SHORT is left alone (pickup, final bar);
 * a bar with no exact solution is left alone. A dotted note keeps its dot (x1.5) when its type changes.
 */
export function repairBars(notes: RhythmNote[], barXs: number[], timeSig: TimeSig, durProbs: number[][]): number[] {
  const out = notes.map((n) => n.beats);
  const target = Math.round(((timeSig.num * 4) / timeSig.den) * UNIT);
  const groups: number[][] = [[]];
  let bar = 0;
  notes.forEach((n, i) => {
    while (bar < barXs.length && n.x > barXs[bar]!) { bar++; groups.push([]); }
    groups[groups.length - 1]!.push(i);
  });
  groups.forEach((idx, g) => {
    if (idx.length === 0) return;
    const sum = idx.reduce((a, i) => a + Math.round(notes[i]!.beats * UNIT), 0);
    if (sum === target) return;
    if (sum < target && (g === 0 || g === groups.length - 1)) return;
    const fixed = solve(idx.map((i) => ({ beats: notes[i]!.beats, probs: durProbs[i] ?? [] })), target);
    if (fixed) idx.forEach((i, k) => { out[i] = fixed[k]!; });
  });
  return out;
}

function solve(bar: { beats: number; probs: number[] }[], target: number): number[] | null {
  type Cell = { cost: number; prev: number; beats: number };
  let layer = new Map<number, Cell>([[0, { cost: 0, prev: -1, beats: 0 }]]);
  const layers: Map<number, Cell>[] = [];
  for (const n of bar) {
    const dotted = !NOTE_TYPE_BEATS.some((b) => Math.abs(b - n.beats) < EPS);
    const next = new Map<number, Cell>();
    for (const [s, cell] of layer) {
      NOTE_TYPE_BEATS.forEach((tb, k) => {
        const beats = dotted ? tb * 1.5 : tb;
        const u = Math.round(beats * UNIT);
        if (u < 1 || s + u > target) return;
        const cost = cell.cost - Math.log(Math.max(n.probs[k] ?? 0, 1e-6));
        const have = next.get(s + u);
        if (!have || cost < have.cost) next.set(s + u, { cost, prev: s, beats });
      });
    }
    layers.push(next);
    layer = next;
  }
  if (!layer.has(target)) return null;
  const res: number[] = [];
  let s = target;
  for (let i = bar.length - 1; i >= 0; i--) {
    const c = layers[i]!.get(s)!;
    res[i] = c.beats;
    s = c.prev;
  }
  return res;
}

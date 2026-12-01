// Pitch from geometry: staff lines found in the pixels, notehead centre -> staff position, key signature and
// in-bar accidentals -> MIDI. Staff position 0 = bottom line E4 (same convention as src/scan/omr.ts posToMidi).
import { posToMidi } from '../scan/omr';
import type { Gray } from './image';
import type { Box } from './strip';

/** The five staff lines as functions of x (page or strip pixels, whichever the image is in). */
export interface LineModel {
  /** y of the bottom line at column x */
  bottomAt(x: number): number;
  /** distance between neighbouring lines at column x */
  spacingAt(x: number): number;
}

/** A detected symbol reduced to what pitch needs: class name and centre. */
export type Sym = { name: string; x: number; y: number };

function linFit(xs: number[], ys: number[]): { a: number; b: number } {
  const n = xs.length;
  if (n < 2) return { a: ys[0] ?? 0, b: 0 };
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); }
  const b = sxx > 0 ? sxy / sxx : 0;
  return { a: my - b * mx, b };
}

/**
 * Find the five staff lines inside a staff box: per column band, the equally spaced comb of five rows with the
 * most ink; then fit bottom line and spacing as linear functions of x (a staff may tilt a little after deskew).
 */
export function staffLines(img: Gray, box: Box): LineModel {
  const [bx0, by0, bx1, by1] = box;
  const d0 = Math.max(2, (by1 - by0) / 4);
  const width = bx1 - bx0;
  const nb = Math.max(1, Math.min(8, Math.floor(width / (8 * d0))));
  const r0 = Math.max(0, Math.floor(by0 - 2 * d0));
  const r1 = Math.min(img.h, Math.ceil(by1 + 2 * d0));
  const bandX: number[] = [];
  const bandBottom: number[] = [];
  const bandD: number[] = [];
  for (let k = 0; k < nb; k++) {
    const c0 = Math.max(0, Math.floor(bx0 + (width * k) / nb));
    const c1 = Math.min(img.w, Math.ceil(bx0 + (width * (k + 1)) / nb));
    if (c1 <= c0 || r1 - r0 < 5) continue;
    const prof = new Float64Array(r1 - r0);
    for (let r = r0; r < r1; r++) {
      let s = 0;
      for (let c = c0; c < c1; c++) s += 255 - img.data[r * img.w + c]!;
      prof[r - r0] = s / (c1 - c0);
    }
    const at = (y: number) => {
      const t = y - r0 - 0.5; // row r covers [r, r+1): its centre is r + 0.5
      const i = Math.floor(t);
      if (i < 0 || i + 1 >= prof.length) return 0;
      const f = t - i;
      return prof[i]! * (1 - f) + prof[i + 1]! * f;
    };
    let best = -1, bb = 0, bd = d0;
    for (let d = 0.6 * d0; d <= 1.4 * d0 + 1e-9; d += 0.04 * d0) {
      for (let b = r0; b <= r1; b += 0.25) {
        let sc = 0;
        for (let j = 0; j < 5; j++) sc += at(b + j * d);
        if (sc > best) { best = sc; bb = b; bd = d; }
      }
    }
    bandX.push((c0 + c1) / 2);
    bandBottom.push(bb + 4 * bd);
    bandD.push(bd);
  }
  if (bandX.length === 0) return { bottomAt: () => (by1 + by0) / 2 + 2 * d0, spacingAt: () => d0 };
  let xs = bandX, bots = bandBottom, ds = bandD;
  let fb = linFit(xs, bots);
  // drop bands that locked onto something else, refit once
  const keep = xs.map((x, i) => Math.abs(bots[i]! - (fb.a + fb.b * x)) <= 0.5 * d0);
  if (keep.some((v) => !v) && keep.filter(Boolean).length >= 2) {
    xs = xs.filter((_, i) => keep[i]);
    bots = bots.filter((_, i) => keep[i]);
    ds = ds.filter((_, i) => keep[i]);
    fb = linFit(xs, bots);
  }
  const fd = linFit(xs, ds);
  return { bottomAt: (x) => fb.a + fb.b * x, spacingAt: (x) => fd.a + fd.b * x };
}

/** Half-spaces above the bottom line, rounded: bottom line E4 = 0, one space below = -2, one space above the top line = 10. */
export function headToPos(y: number, x: number, lines: LineModel): number {
  return Math.round((lines.bottomAt(x) - y) / (lines.spacingAt(x) / 2));
}

const isHead = (n: string) => n.startsWith('noteheadBlack') || n.startsWith('noteheadHalf') || n.startsWith('noteheadWhole');

/**
 * Sharps positive, flats negative: the accidentals between the clef and the first notehead (and before the time
 * signature, if there is one). An accidental written right before the first note with no time signature is
 * counted here too; a time signature is what separates the two.
 */
export function keySignature(symbols: Sym[], lines: LineModel): number {
  const clefs = symbols.filter((s) => s.name === 'clefG');
  const from = clefs.length ? Math.min(...clefs.map((s) => s.x)) : -Infinity;
  const heads = symbols.filter((s) => isHead(s.name) && s.x > from);
  const times = symbols.filter((s) => s.name.startsWith('timeSig') && s.x > from);
  const limit = Math.min(heads.length ? Math.min(...heads.map((s) => s.x)) : Infinity, times.length ? Math.min(...times.map((s) => s.x)) : Infinity);
  let sharps = 0, flats = 0;
  for (const s of symbols) {
    if (s.x <= from || s.x >= limit) continue;
    const pos = headToPos(s.y, s.x, lines);
    if (pos < -2 || pos > 12) continue; // stray detection far off the staff
    if (s.name === 'accidentalSharp') sharps++;
    else if (s.name === 'accidentalFlat') flats++;
  }
  return sharps >= flats ? sharps : -flats;
}

/**
 * Per note (sorted by x): the accidental that applies, +1 sharp, -1 flat, 0 natural, undefined none. An accidental
 * belongs to the nearest note to its right (within 4 spacings) at its staff position (+-1 for the flat's offset)
 * and holds for later notes on the same position until a bar line.
 */
export function inBarAlterations(notes: { x: number; pos: number }[], accs: Sym[], barXs: number[], lines: LineModel): (number | undefined)[] {
  const own = new Map<number, number>();
  for (const a of accs) {
    const v = a.name === 'accidentalSharp' ? 1 : a.name === 'accidentalFlat' ? -1 : a.name === 'accidentalNatural' ? 0 : undefined;
    if (v === undefined) continue;
    const apos = headToPos(a.y, a.x, lines);
    const reach = 4 * lines.spacingAt(a.x);
    let best = -1;
    notes.forEach((n, i) => {
      if (n.x <= a.x || n.x - a.x > reach || Math.abs(n.pos - apos) > 1) return;
      if (best < 0 || n.x < notes[best]!.x) best = i;
    });
    if (best >= 0 && !own.has(best)) own.set(best, v);
  }
  const out: (number | undefined)[] = [];
  let held = new Map<number, number>();
  notes.forEach((n, i) => {
    const prevX = i > 0 ? notes[i - 1]!.x : -Infinity;
    if (barXs.some((b) => b > prevX && b <= n.x)) held = new Map();
    const mine = own.get(i);
    if (mine !== undefined) held.set(n.pos, mine);
    out.push(held.get(n.pos));
  });
  return out;
}

/** MIDI for a staff position: an explicit alteration (0 = natural) replaces the key signature for that note. */
export function midiOf(pos: number, key: number, alteration: number | undefined): number {
  return alteration === undefined ? posToMidi(pos, key) : posToMidi(pos, 0) + alteration;
}

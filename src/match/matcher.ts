import type { Note, Song } from '../song/types';
import { deriveKeySig } from '../song/keySig';

export type Match = { libraryId: string; score: number; transpose: number };

export const MATCH_THRESHOLD = 0.6;

const MIN_NOTES = 5;
const INTERVAL_MATCH = 2;
const DURATION_BONUS = 0.5;
const MISMATCH = -1.5;
const GAP = -1.5;
const MAX_STEP = INTERVAL_MATCH + DURATION_BONUS;

/** Duration ratio of each note to the previous one, so tempo cancels out. */
function stepDurationRatio(notes: Note[], i: number): number {
  const prev = notes[i - 1]?.beats ?? 1;
  const cur = notes[i]?.beats ?? 1;
  return cur / (prev || 1);
}

function sameDuration(a: number, b: number): boolean {
  const r = a / b;
  return r > 1 / 1.3 && r < 1.3;
}

type Alignment = { score: number; pairs: Array<[number, number]> };

/** Smith-Waterman over interval sequences. Step i is the move from note i to note i+1. */
function align(query: Note[], lib: Note[]): Alignment {
  const n = query.length - 1;
  const m = lib.length - 1;
  const qi: number[] = [];
  const li: number[] = [];
  for (let i = 0; i < n; i++) qi.push((query[i + 1]?.midi ?? 0) - (query[i]?.midi ?? 0));
  for (let j = 0; j < m; j++) li.push((lib[j + 1]?.midi ?? 0) - (lib[j]?.midi ?? 0));

  const w = m + 1;
  const H = new Float64Array((n + 1) * w);
  const from = new Int8Array((n + 1) * w); // 0 stop, 1 diag, 2 up, 3 left
  let best = 0;
  let bi = 0;
  let bj = 0;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const same = qi[i - 1] === li[j - 1];
      let s = MISMATCH;
      if (same) {
        s = INTERVAL_MATCH;
        if (sameDuration(stepDurationRatio(query, i), stepDurationRatio(lib, j))) s += DURATION_BONUS;
      }
      const diag = (H[(i - 1) * w + (j - 1)] ?? 0) + s;
      const up = (H[(i - 1) * w + j] ?? 0) + GAP;
      const left = (H[i * w + (j - 1)] ?? 0) + GAP;
      let v = 0;
      let f = 0;
      if (diag > v) { v = diag; f = 1; }
      if (up > v) { v = up; f = 2; }
      if (left > v) { v = left; f = 3; }
      H[i * w + j] = v;
      from[i * w + j] = f;
      if (v > best) { best = v; bi = i; bj = j; }
    }
  }
  // Trace back; collect aligned note pairs (query note index, library note index).
  const pairs: Array<[number, number]> = [];
  let i = bi;
  let j = bj;
  while (i > 0 && j > 0 && (H[i * w + j] ?? 0) > 0) {
    const f = from[i * w + j];
    if (f === 1) {
      pairs.push([i - 1, j - 1], [i, j]);
      i--; j--;
    } else if (f === 2) i--;
    else if (f === 3) j--;
    else break;
  }
  return { score: best, pairs };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  if (s.length === 0) return 0;
  return s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
}

/** The normalised alignment score of `notes` against `song`, unthresholded (0 when either side is under 2 notes). */
export function matchScore(notes: Note[], song: Song): number {
  if (notes.length < 2 || song.notes.length < 2) return 0;
  return align(notes, song.notes).score / ((notes.length - 1) * MAX_STEP);
}

export function matchSong(notes: Note[], library: Song[]): Match | null {
  if (notes.length < MIN_NOTES) return null;
  let best: Match | null = null;
  for (const song of library) {
    if (song.notes.length < 2) continue;
    const norm = matchScore(notes, song);
    if (best && norm <= best.score) continue;
    const { pairs } = align(notes, song.notes);
    const diffs = pairs.map(([qIdx, lIdx]) => (notes[qIdx]?.midi ?? 0) - (song.notes[lIdx]?.midi ?? 0));
    best = { libraryId: song.id, score: norm, transpose: median(diffs) };
  }
  return best && best.score >= MATCH_THRESHOLD ? best : null;
}

export function adoptLibrary(lib: Song, transpose: number): Song {
  const t = Math.round(transpose);
  const notes = lib.notes.map((n) => ({ ...n, midi: n.midi + t }));
  return {
    ...lib,
    id: crypto.randomUUID(),
    source: 'library',
    libraryId: lib.id,
    createdAt: Date.now(),
    notes,
    keySig: deriveKeySig(notes),
  };
}

/**
 * Shifts `transpose` by whole octaves so every adopted note lies in the written range 60-86.
 * Picks the valid shift nearest the input. When none exists, returns transpose % 12 nearest 0.
 */
export function foldTranspose(lib: Song, rawTranspose: number): number {
  const transpose = Math.round(rawTranspose);
  const mids = lib.notes.map((n) => n.midi);
  const lo = Math.min(...mids);
  const hi = Math.max(...mids);
  let best: number | null = null;
  for (let k = -8; k <= 8; k++) {
    const t = transpose + 12 * k;
    if (lo + t < 60 || hi + t > 86) continue;
    if (best === null || Math.abs(t - transpose) < Math.abs(best - transpose)) best = t;
  }
  if (best !== null) return best;
  let r = transpose % 12;
  if (r > 6) r -= 12;
  if (r < -6) r += 12;
  return r + 0;
}

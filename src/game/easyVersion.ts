import { barLength } from '../song/constants';
import { LIBRARY } from '../library/songs';
import type { Note, Song } from '../song/types';
import { FOLD_BELOW_S, recognisability, structuralNotes } from './recognise';

export { FOLD_BELOW_S };

const EPS = 1e-3;
const STEP = 2;
const HEAVY_BELOW_S = 0.4;

/** Is the move from midi `a` to `b` a step (1 or 2 semitones)? Returns the direction, or 0 when it is not a step. */
const stepDir = (a: number, b: number): number => {
  const d = b - a;
  return Math.abs(d) >= 1 && Math.abs(d) <= STEP ? Math.sign(d) : 0;
};

/**
 * Indexes of the notes the ornament rule folds away at `tempo`, ascending. A note folds only when it is short,
 * not structural (see `structuralNotes`) and one of these figures: a neighbour note (folds with the repeat of the
 * note before it), a passing note, or a note of a run of 3 or more short step notes in one direction (the run's
 * first note stays when it is on a half-beat). At most 1 in 3 notes of a bar fold (2 in 3 when `heavy`), shortest
 * first, and a fold never leaves two equal pitches side by side. `divisor` (default 3) thins the limit to 1 in
 * `divisor` notes: `easyVersion` raises it until the version passes the gate.
 */
export function ornamentFolds(song: Song, tempo: number, heavy = false, divisor = 3): number[] {
  const ns = song.notes;
  const below = heavy ? HEAVY_BELOW_S : FOLD_BELOW_S;
  const structural = structuralNotes(song, tempo, below);
  const perBar = barLength(song.timeSig);
  const secs = (n: Note): number => (n.beats * 60) / (song.bpm * tempo);
  const posOf = (n: Note): number => (((n.beat - song.pickupBeats) % perBar) + perBar) % perBar;
  const barOf = (n: Note): number => Math.floor((n.beat - song.pickupBeats + EPS) / perBar);
  const short = (i: number): boolean => secs(ns[i]!) < below - EPS;
  const free = (i: number): boolean => short(i) && !structural.has(i);

  // Runs: 3 or more short notes moving by step in one direction.
  const inRun = new Set<number>();
  const runFirst = new Set<number>();
  for (let i = 0; i < ns.length; ) {
    let j = i;
    const dir = i + 1 < ns.length && short(i) && short(i + 1) ? stepDir(ns[i]!.midi, ns[i + 1]!.midi) : 0;
    if (dir !== 0) {
      j = i + 1;
      while (j + 1 < ns.length && short(j + 1) && stepDir(ns[j]!.midi, ns[j + 1]!.midi) === dir) j++;
    }
    if (j - i + 1 >= 3) {
      for (let k = i; k <= j; k++) inRun.add(k);
      runFirst.add(i);
    }
    i = j + 1;
  }

  // Candidates are units: one note, or a neighbour note with the repeat after it.
  const units: number[][] = [];
  ns.forEach((n, i) => {
    if (!free(i)) return;
    const prev = ns[i - 1];
    const next = ns[i + 1];
    if (!prev || !next) return;
    const halfBeatRunStart = runFirst.has(i) && Math.abs((posOf(n) % 1) - 0.5) < EPS;
    if (halfBeatRunStart) return;
    const sIn = stepDir(prev.midi, n.midi);
    const sOut = stepDir(n.midi, next.midi);
    const passing = sIn !== 0 && sIn === sOut;
    if (passing || inRun.has(i)) units.push([i]);
    else if (sIn !== 0 && next.midi === prev.midi && free(i + 1)) units.push([i, i + 1]);
  });

  const bars = new Map<number, number[][]>();
  for (const u of units) bars.set(barOf(ns[u[0]!]!), [...(bars.get(barOf(ns[u[0]!]!)) ?? []), u]);
  const count = new Map<number, number>();
  ns.forEach((n) => count.set(barOf(n), (count.get(barOf(n)) ?? 0) + 1));

  const fold = new Set<number>();
  for (const [bar, cand] of bars) {
    const total = count.get(bar)!;
    let room = Math.floor((total * (heavy ? 2 : 1)) / divisor);
    // Shortest first, then the weaker position (further from a whole beat), then the later one.
    cand.sort((a, b) => {
      const na = ns[a[0]!]!;
      const nb = ns[b[0]!]!;
      return na.beats - nb.beats || (posOf(nb) % 1) - (posOf(na) % 1) || b[0]! - a[0]!;
    });
    for (const u of cand) {
      if (u.length > room || u.some((i) => fold.has(i))) continue;
      // A fold must not make two equal pitches neighbours: repeats are the detector's hardest case.
      let p = u[0]! - 1;
      while (p >= 0 && fold.has(p)) p--;
      let q = u[u.length - 1]! + 1;
      while (q < ns.length && fold.has(q)) q++;
      if (p >= 0 && q < ns.length && ns[p]!.midi === ns[q]!.midi) continue;
      u.forEach((i) => fold.add(i));
      room -= u.length;
    }
  }
  return [...fold].sort((a, b) => a - b);
}

/** Applies `fold`: each folded note's length goes to the kept note before it. Note 0 never folds. */
function applyFolds(song: Song, fold: Set<number>): Song {
  const kept: Note[] = [];
  song.notes.forEach((n, i) => {
    const last = kept[kept.length - 1];
    if (!fold.has(i)) kept.push({ ...n });
    else if (last && Math.abs(last.beat + last.beats - n.beat) < EPS) last.beats += n.beats;
  });
  return { ...song, notes: kept };
}

/** The densest fold limit is 1 in 3 notes of a bar; the gate may thin it down to 1 in this many. */
const MAX_DIVISOR = 12;

/**
 * The Easy version of a song: the ornament rule (see `ornamentFolds`) leaves out quick ornament notes and keeps
 * the tune. The version must pass `recognisability` against `library` (the song itself is added to the pool).
 * It starts at 1 in 3 notes of a bar and thins the limit (1 in 4, 1 in 5, ...) until the gate passes. When no
 * density passes, the song comes back unchanged with `folded` 0. `heavy` doubles the limits, is never gated and
 * is for the name-that-tune page only. `self` is the version's score against the song (1 when nothing folds).
 */
type EasyResult = { song: Song; folded: number; self: number };

// One result per song object, tempo and mode, for the library gate only: playScreen calls this on every render,
// and the gate can run up to 10 library matches (24 ms for British Grenadiers on a Mac, 2026-12-02).
const cache = new WeakMap<Song, Map<string, EasyResult>>();

export function easyVersion(
  song: Song,
  tempo: number,
  library: Song[] = LIBRARY,
  opts: { heavy?: boolean } = {},
): EasyResult {
  if (library !== LIBRARY) return computeEasy(song, tempo, library, opts);
  const key = `${tempo}:${opts.heavy ? 1 : 0}`;
  let bySong = cache.get(song);
  if (!bySong) { bySong = new Map(); cache.set(song, bySong); }
  let hit = bySong.get(key);
  if (!hit) { hit = computeEasy(song, tempo, library, opts); bySong.set(key, hit); }
  return hit;
}

function computeEasy(song: Song, tempo: number, library: Song[], opts: { heavy?: boolean }): EasyResult {
  const unchanged = { song, folded: 0, self: 1 };
  let prev = -1;
  for (let divisor = 3; divisor <= (opts.heavy ? 3 : MAX_DIVISOR); divisor++) {
    const folds = ornamentFolds(song, tempo, opts.heavy, divisor);
    if (folds.length === 0 || folds.length >= song.notes.length) return unchanged;
    if (folds.length === prev) continue; // the thicker limit gave the same folds and failed
    prev = folds.length;
    const easy = applyFolds(song, new Set(folds));
    const r = recognisability(easy, song, library, tempo);
    if (opts.heavy || r.pass) return { song: easy, folded: song.notes.length - easy.notes.length, self: r.self };
  }
  return unchanged;
}

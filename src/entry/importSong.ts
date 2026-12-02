import type { Note, Song, SongOrigin, TimeSig } from '../song/types';
import { SIGS, BPM_MIN, BPM_MAX } from '../song/constants';
import { isValidSong } from '../song/validate';
import { SOPRANO } from '../song/instruments';
import { bestKey, rangeOf, transposeSong } from '../song/transpose';

/** One melodic line read from a file. Positions in quarter notes, unquantised; tick 0 is a bar line. */
export type ImportLine = {
  label: string;
  noteCount: number;
  notes: { midi: number; startQ: number; lenQ: number }[];
  bpm: number;
  timeSig: TimeSig;
  keySig: number;
};
export type RawNote = ImportLine['notes'][number];

/** A stored song must lie in the validator's window, which is the soprano's written range. */
const RANGE = rangeOf(SOPRANO);

/** A time signature the game supports. 2/2 and 12/8 map to the same bar length family; others to 4/4. */
export function supportedSig(num: number, den: number): TimeSig {
  const hit = SIGS.find(([a, b]) => a === num && b === den);
  if (hit) return hit;
  if (num === 2 && den === 2) return [4, 4];
  if (num === 12 && den === 8) return [6, 8];
  return [4, 4];
}

/**
 * Keep the highest note at each onset and cut each note at the next onset, so the line is
 * monophonic. Input in any order. Notes with the same start compare by exact position.
 */
export function topLine(notes: RawNote[]): RawNote[] {
  const byStart = new Map<number, RawNote>();
  for (const n of notes) {
    const cur = byStart.get(n.startQ);
    if (!cur || n.midi > cur.midi) byStart.set(n.startQ, n);
  }
  const sorted = [...byStart.values()].sort((a, b) => a.startQ - b.startQ);
  return sorted.map((n, i) => {
    const next = sorted[i + 1];
    return { ...n, lenQ: next ? Math.min(n.lenQ, next.startQ - n.startQ) : n.lenQ };
  });
}

/**
 * A playable private song from an imported line: positions snap to the 1/12-beat lattice, the
 * first note starts at beat 0 with the pickup up to the next bar line, and the line moves by
 * whole octaves into the stored range, else into the best key (`bestKey`). Null when no key fits.
 */
export function toImportedSong(line: ImportLine, title: string, origin: Extract<SongOrigin, 'midi' | 'musicxml' | 'scan'>): Song | null {
  const ticks = topLine(line.notes)
    .map((n) => {
      // Snap both ends, so a note cut at the next onset ends exactly where that note starts.
      const start = Math.round(n.startQ * 12);
      return { midi: Math.round(n.midi), start, len: Math.max(1, Math.round((n.startQ + n.lenQ) * 12) - start) };
    })
    .filter((n) => Number.isFinite(n.start) && Number.isFinite(n.len));
  const first = ticks[0];
  if (!first) return null;
  // Two notes may snap onto the same tick; keep the higher one.
  const lattice: typeof ticks = [];
  for (const n of ticks) {
    const prev = lattice[lattice.length - 1];
    if (prev && prev.start === n.start) {
      if (n.midi > prev.midi) lattice[lattice.length - 1] = n;
    } else lattice.push(n);
  }
  const bar = Math.round(((line.timeSig[0] * 4) / line.timeSig[1]) * 12);
  const s0 = first.start;
  const pickup = (((bar - (s0 % bar)) % bar) + bar) % bar;

  let lo = Infinity;
  let hi = -Infinity;
  for (const n of lattice) {
    if (n.midi < lo) lo = n.midi;
    if (n.midi > hi) hi = n.midi;
  }
  let shift: number | null = null;
  for (const k of [0, 12, -12, 24, -24, 36, -36, 48, -48]) {
    if (lo + k >= RANGE.low && hi + k <= RANGE.high) {
      shift = k;
      break;
    }
  }
  const keySig = Math.min(7, Math.max(-7, Math.round(line.keySig)));
  const base = (k: number): Song => transposeSong({
    id: '', title: '', bpm: 100, timeSig: line.timeSig, pickupBeats: 0, keySig, source: 'recorded', createdAt: 0,
    notes: lattice.map((n) => ({ midi: n.midi, beat: (n.start - s0) / 12, beats: n.len / 12 })),
  }, k);
  if (shift === null) {
    // No octave fits: move by the key shift with the fewest accidentals that fits.
    shift = bestKey(base(0), RANGE);
    if (shift === null) return null;
  }
  const moved = base(shift);

  const song: Song = {
    id: crypto.randomUUID(),
    title: title.trim().slice(0, 60) || line.label,
    bpm: Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(line.bpm))),
    notes: moved.notes,
    timeSig: line.timeSig,
    pickupBeats: pickup / 12,
    keySig: Math.min(7, Math.max(-7, moved.keySig)),
    source: 'recorded',
    origin,
    createdAt: Date.now(),
  };
  return isValidSong(song) ? song : null;
}

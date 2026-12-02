import { barLength } from '../song/constants';
import type { Song } from '../song/types';
import { matchScore } from '../match/matcher';
import { splitPhrases } from './phrases';

/** A note shorter than this at Easy tempo, in seconds, may fold away. */
export const FOLD_BELOW_S = 0.25;

/** Gate start value: the school British Grenadiers against the fife version scores 0.68. */
export const EASY_MIN_SELF = 0.68;

const EPS = 1e-3;
const LEAP = 3;

/** Beat positions inside a bar (in quarter-note beats) that carry the pulse. */
export function mainBeats(timeSig: Song['timeSig']): number[] {
  const [num, den] = timeSig;
  if (den === 8) return [0, 1.5]; // 6/8: two dotted-quarter pulses
  if (num === 2) return [0, 1];
  if (num === 4) return [0, 2];
  return [0]; // 3/4
}

/**
 * Indexes of the notes that never fold: main beats, first and last note of a phrase and of the song,
 * contour extremes (3+ semitones beyond a neighbour, beyond both), both ends of a leap (3+ semitones),
 * and notes lasting at least `foldBelow` seconds at `tempo`.
 */
export function structuralNotes(song: Song, tempo: number, foldBelow = FOLD_BELOW_S): Set<number> {
  const out = new Set<number>();
  const ns = song.notes;
  if (ns.length === 0) return out;
  const perBar = barLength(song.timeSig);
  const strong = mainBeats(song.timeSig);
  ns.forEach((n, i) => {
    const pos = (((n.beat - song.pickupBeats) % perBar) + perBar) % perBar;
    if (strong.some((s) => Math.abs(pos - s) < EPS || Math.abs(pos - s - perBar) < EPS)) out.add(i);
    if ((n.beats * 60) / (song.bpm * tempo) >= foldBelow - EPS) out.add(i);
    const prev = ns[i - 1];
    const next = ns[i + 1];
    if (prev && next) {
      const up = n.midi > prev.midi && n.midi > next.midi;
      const down = n.midi < prev.midi && n.midi < next.midi;
      const far = Math.abs(n.midi - prev.midi) >= LEAP || Math.abs(n.midi - next.midi) >= LEAP;
      if ((up || down) && far) out.add(i);
    }
    if (prev && Math.abs(n.midi - prev.midi) >= LEAP) {
      out.add(i);
      out.add(i - 1);
    }
  });
  out.add(0);
  out.add(ns.length - 1);
  for (const p of splitPhrases(song)) {
    let first = -1;
    let last = -1;
    ns.forEach((n, i) => {
      if (n.beat >= p.fromBeat - EPS && n.beat < p.toBeat - EPS) {
        if (first < 0) first = i;
        last = i;
      }
    });
    if (first >= 0) {
      out.add(first);
      out.add(last);
    }
  }
  return out;
}

/**
 * How well `easy` still is `original`: its self-score (unthresholded), whether the original is the best match over
 * `library` (plus the original itself), and whether every structural note of the original survives at the same
 * beat and pitch. `pass` needs all three, with `self` at least EASY_MIN_SELF.
 */
export function recognisability(
  easy: Song,
  original: Song,
  library: Song[],
  tempo: number,
): { self: number; identified: boolean; skeleton: boolean; pass: boolean } {
  const self = matchScore(easy.notes, original);
  const pool = library.some((s) => s.id === original.id) ? library : [...library, original];
  const identified = pool.every((s) => s.id === original.id || matchScore(easy.notes, s) <= self);
  const kept = new Set(easy.notes.map((n) => `${n.beat.toFixed(3)}:${n.midi}`));
  const skeleton = [...structuralNotes(original, tempo)].every((i) => {
    const n = original.notes[i]!;
    return kept.has(`${n.beat.toFixed(3)}:${n.midi}`);
  });
  return { self, identified, skeleton, pass: identified && skeleton && self >= EASY_MIN_SELF };
}

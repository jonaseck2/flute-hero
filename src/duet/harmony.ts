// Harmony generator: extra parts for one melody, in the melody's rhythm (written pitch, 60-86).
// Part 2 a diatonic third below, part 3 a sixth below, part 4 a fifth above. Used by Duet and by second harmony.
import { isCollision } from './collision';
import type { Song } from '../song/types';

const LO = 60;
const HI = 86;
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** Midi pitches of the song's major scale from 0 to 127, ascending. */
function ladderOf(keySig: number): number[] {
  const tonic = (((keySig * 7) % 12) + 12) % 12;
  const out: number[] = [];
  for (let m = 0; m < 128; m++) if (MAJOR.includes((((m - tonic) % 12) + 12) % 12)) out.push(m);
  return out;
}

/** `steps` scale steps from `m` (negative = down). A chromatic `m` keeps its offset above the scale tone beneath it. */
function stepFrom(ladder: number[], m: number, steps: number): number {
  let idx = 0;
  while (idx + 1 < ladder.length && ladder[idx + 1]! <= m) idx++;
  const off = m - ladder[idx]!;
  return (ladder[Math.max(0, Math.min(ladder.length - 1, idx + steps))] ?? m) + off;
}

const inRange = (m: number): boolean => m >= LO && m <= HI;

/** Moves a pitch by octaves into 60-86 (the validator's window). */
function fold(m: number): number {
  let x = m;
  while (x < LO) x += 12;
  while (x > HI) x -= 12;
  return x;
}

/**
 * `parts` songs (2 to 4) over one melody. Index 0 is `song` unchanged. At every note index no two parts
 * form a unison, octave, twelfth or double octave (written pitch).
 */
export function harmonyParts(song: Song, parts: number): Song[] {
  const n = Math.max(2, Math.min(4, Math.round(parts)));
  const ladder = ladderOf(song.keySig);
  const plan: ((m: number) => number)[] = [
    (m) => stepFrom(ladder, m, -2),
    (m) => stepFrom(ladder, m, -5),
    (m) => stepFrom(ladder, m, 4),
  ];
  const out: Song[] = [song];
  for (let p = 1; p < n; p++) {
    const notes = song.notes.map((note, i) => {
      const taken = out.map((s) => s.notes[i]!.midi);
      const first = fold(plan[p - 1]!(note.midi));
      const clash = (m: number): boolean => taken.some((t) => isCollision(t, m));
      let midi = first;
      if (clash(midi)) {
        const base = plan[p - 1]!(note.midi);
        const tries = [base + 12, base - 12, stepFrom(ladder, base, 1), stepFrom(ladder, base, -1), stepFrom(ladder, base, 2), stepFrom(ladder, base, -2)];
        const found = tries.map((m) => (inRange(m) ? m : fold(m))).find((m) => !clash(m));
        if (found !== undefined) midi = found;
      }
      return { ...note, midi };
    });
    out.push({ ...song, id: `${song.id}-part${p + 1}`, notes });
  }
  return out;
}

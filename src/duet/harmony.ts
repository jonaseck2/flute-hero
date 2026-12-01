// Harmony generator: extra parts for one melody, in the melody's rhythm (written pitch, 60-86).
// Part 2 a diatonic third below, part 3 a sixth below, part 4 a fifth above. Used by Duet and by second harmony.
import { isCollision } from './collision';
import type { Song } from '../song/types';
import { fitOctaves, type Instrument } from '../song/instruments';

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
 * form a unison, octave, twelfth or double octave. Without `insts` this holds in written pitch. With `insts`
 * (part p played on insts[p]) it holds in sounding pitch after fitOctaves, as DuetJudge hears it.
 */
export function harmonyParts(song: Song, parts: number, insts?: Instrument[]): Song[] {
  const n = Math.max(2, Math.min(4, Math.round(parts)));
  const ladder = ladderOf(song.keySig);
  const plan: ((m: number) => number)[] = [
    (m) => stepFrom(ladder, m, -2),
    (m) => stepFrom(ladder, m, -5),
    (m) => stepFrom(ladder, m, 4),
  ];
  /** Written to sounding pitch of part p, as it is played: its octave fit minus the written offset. 0 without insts. */
  const toSounding = (part: Song, p: number): number => {
    const inst = insts?.[p];
    return inst ? fitOctaves(part, inst).shift - inst.writtenOffset : 0;
  };
  const out: Song[] = [song];
  const sounding: number[][] = [song.notes.map((x) => x.midi + toSounding(song, 0))];
  for (let p = 1; p < n; p++) {
    const firsts = song.notes.map((note) => ({ ...note, midi: fold(plan[p - 1]!(note.midi)) }));
    let part: Song = { ...song, id: `${song.id}-part${p + 1}`, notes: firsts };
    // The octave fit depends on the repaired notes: repair again until the fit holds (it settles in one or two rounds).
    for (let round = 0, d = toSounding(part, p), last = NaN; round < 3 && d !== last; round++, last = d, d = toSounding(part, p)) {
      const notes = song.notes.map((note, i) => {
        // With insts a second at any pitch is avoided too: DuetJudge hears a silent part a second from a played one as present.
        const clash = (m: number): boolean => sounding.some((s) => isCollision(s[i]!, m + d) || (insts !== undefined && Math.abs(s[i]! - m - d) <= 2));
        let midi = firsts[i]!.midi;
        if (clash(midi)) {
          const base = plan[p - 1]!(note.midi);
          const tries = [base + 12, base - 12, stepFrom(ladder, base, 1), stepFrom(ladder, base, -1), stepFrom(ladder, base, 2), stepFrom(ladder, base, -2)];
          const found = tries.map((m) => (inRange(m) ? m : fold(m))).find((m) => !clash(m));
          if (found !== undefined) midi = found;
        }
        return { ...note, midi };
      });
      part = { ...part, notes };
    }
    const d = toSounding(part, p);
    sounding.push(part.notes.map((x) => x.midi + d));
    out.push(part);
  }
  return out;
}

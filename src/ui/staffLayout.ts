import type { Song } from '../song/types';

export type Accidental = '♯' | '♭' | '♮' | null;

/** Natural pitch class per letter C D E F G A B. */
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
/** Letter indices (C=0) in key-signature order. */
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6];
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];
/** Diatonic number of E4, the bottom line. */
const E4 = 4 * 7 + 2;

/** Alteration a key signature gives a letter: +1, −1 or 0. */
export function keyAlter(letter: number, keySig: number): number {
  if (keySig > 0) return SHARP_ORDER.slice(0, keySig).includes(letter) ? 1 : 0;
  if (keySig < 0) return FLAT_ORDER.slice(0, -keySig).includes(letter) ? -1 : 0;
  return 0;
}

/** Step 0 = E4 bottom line, 1 = F4 space, 4 = B4 middle line, 8 = F5 top line. */
export function staffY(midi: number, keySig: number): { step: number; accidental: Accidental } {
  const pc = ((midi % 12) + 12) % 12;
  let letter = LETTER_PC.indexOf(pc);
  let alter = 0;
  if (letter < 0) {
    if (keySig >= 0) { letter = LETTER_PC.indexOf(pc - 1); alter = 1; }
    else { letter = LETTER_PC.indexOf(pc + 1); alter = -1; }
  }
  const octave = Math.floor((midi - alter) / 12) - 1;
  const step = octave * 7 + letter - E4;
  const k = keyAlter(letter, keySig);
  const accidental: Accidental = alter === k ? null : alter === 1 ? '♯' : alter === -1 ? '♭' : '♮';
  return { step, accidental };
}

/** Steps (even numbers) that need a ledger line to reach this note. */
export function ledgerLines(step: number): number[] {
  const out: number[] = [];
  if (step <= -2) for (let s = -2; s >= step; s -= 2) out.push(s);
  else if (step >= 10) for (let s = 10; s <= step; s += 2) out.push(s);
  return out;
}

/** Beats (in quarters) of every bar line, the first at the end of the pickup. */
export function barBeats(song: Song): number[] {
  const [n, d] = song.timeSig;
  const len = (n * 4) / d;
  const end = song.notes.reduce((m, x) => Math.max(m, x.beat + x.beats), 0);
  const out: number[] = [];
  for (let b = song.pickupBeats; b <= end + 1e-9; b += len) out.push(b);
  return out;
}

export function headKind(beats: number): 'filled' | 'open' {
  return beats >= 2 ? 'open' : 'filled';
}
